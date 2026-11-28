from fastapi import FastAPI, HTTPException, Header, Depends
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field, EmailStr
from typing import Optional
from datetime import datetime, date, timedelta
import sqlite3, os, re, hashlib, hmac, secrets, base64

DB_PATH = os.getenv('DB_PATH', os.path.join(os.path.dirname(__file__), 'vyapaarai.db'))
os.makedirs(os.path.dirname(DB_PATH) or '.', exist_ok=True)
APP_SECRET = os.getenv('APP_SECRET', 'CHANGE_THIS_LOCAL_DEMO_SECRET_BEFORE_DEPLOYMENT')
app = FastAPI(title='VyapaarAI API', version='2.0.0')
app.add_middleware(CORSMiddleware, allow_origins=['*'], allow_credentials=True, allow_methods=['*'], allow_headers=['*'])

def db():
    c=sqlite3.connect(DB_PATH); c.row_factory=sqlite3.Row; c.execute('PRAGMA foreign_keys=ON'); return c

def pw_hash(password: str, salt: bytes=None):
    salt=salt or secrets.token_bytes(16)
    digest=hashlib.pbkdf2_hmac('sha256', password.encode(), salt, 310000)
    return base64.b64encode(salt).decode()+'.'+base64.b64encode(digest).decode()

def pw_verify(password, stored):
    try:
        s,d=stored.split('.'); return hmac.compare_digest(base64.b64decode(d), hashlib.pbkdf2_hmac('sha256',password.encode(),base64.b64decode(s),310000))
    except Exception: return False

def make_token(user_id, shop_id):
    payload=f'{user_id}:{shop_id}:{int((datetime.utcnow()+timedelta(days=7)).timestamp())}'
    sig=hmac.new(APP_SECRET.encode(),payload.encode(),hashlib.sha256).hexdigest()
    return base64.urlsafe_b64encode(f'{payload}:{sig}'.encode()).decode()

def current_user(authorization: Optional[str]=Header(default=None)):
    if not authorization or not authorization.lower().startswith('bearer '): raise HTTPException(401,'Please log in to continue.')
    try:
        raw=base64.urlsafe_b64decode(authorization.split(' ',1)[1].encode()).decode(); uid,sid,exp,sig=raw.split(':')
        payload=f'{uid}:{sid}:{exp}'; expected=hmac.new(APP_SECRET.encode(),payload.encode(),hashlib.sha256).hexdigest()
        if not hmac.compare_digest(sig,expected) or int(exp)<int(datetime.utcnow().timestamp()): raise ValueError()
        with db() as c:
            u=c.execute('SELECT id,email,name,shop_id FROM users WHERE id=? AND shop_id=?',(int(uid),int(sid))).fetchone()
        if not u: raise ValueError()
        return dict(u)
    except Exception: raise HTTPException(401,'Your session is invalid or expired. Please log in again.')

def init_db():
    with db() as c:
        c.executescript('''
        CREATE TABLE IF NOT EXISTS shops(id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, created_at TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY AUTOINCREMENT, shop_id INTEGER NOT NULL REFERENCES shops(id), name TEXT NOT NULL, email TEXT NOT NULL UNIQUE COLLATE NOCASE, password_hash TEXT NOT NULL, created_at TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS products(id INTEGER PRIMARY KEY AUTOINCREMENT, shop_id INTEGER NOT NULL REFERENCES shops(id), name TEXT NOT NULL, unit TEXT NOT NULL DEFAULT 'unit', stock REAL NOT NULL DEFAULT 0, price REAL NOT NULL DEFAULT 0, updated_at TEXT NOT NULL, UNIQUE(shop_id,name));
        CREATE TABLE IF NOT EXISTS sales(id INTEGER PRIMARY KEY AUTOINCREMENT, shop_id INTEGER NOT NULL REFERENCES shops(id), product_id INTEGER, product_name TEXT NOT NULL, quantity REAL NOT NULL, amount REAL NOT NULL, created_at TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS expenses(id INTEGER PRIMARY KEY AUTOINCREMENT, shop_id INTEGER NOT NULL REFERENCES shops(id), description TEXT NOT NULL, amount REAL NOT NULL, created_at TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS customers(id INTEGER PRIMARY KEY AUTOINCREMENT, shop_id INTEGER NOT NULL REFERENCES shops(id), name TEXT NOT NULL, balance REAL NOT NULL DEFAULT 0, UNIQUE(shop_id,name));
        CREATE TABLE IF NOT EXISTS payments(id INTEGER PRIMARY KEY AUTOINCREMENT, shop_id INTEGER NOT NULL REFERENCES shops(id), customer_name TEXT NOT NULL, amount REAL NOT NULL, created_at TEXT NOT NULL);
        ''')
        c.executescript('CREATE INDEX IF NOT EXISTS idx_products_shop ON products(shop_id); CREATE INDEX IF NOT EXISTS idx_sales_shop_date ON sales(shop_id,created_at); CREATE INDEX IF NOT EXISTS idx_expenses_shop_date ON expenses(shop_id,created_at);')
init_db()

class SignupIn(BaseModel):
    name:str=Field(min_length=2,max_length=80); shop_name:str=Field(min_length=2,max_length=100); email:EmailStr; password:str=Field(min_length=8,max_length=128)
class LoginIn(BaseModel): email:EmailStr; password:str
class SaleIn(BaseModel): product:str; quantity:float=Field(gt=0); amount:float=Field(gt=0)
class StockIn(BaseModel): product:str; quantity:float=Field(gt=0); unit:str='unit'; price:float=Field(ge=0)
class ExpenseIn(BaseModel): description:str; amount:float=Field(gt=0)
class PaymentIn(BaseModel): customer:str; amount:float=Field(gt=0)
class CommandIn(BaseModel): text:str
class AskIn(BaseModel): question:str

def seed_shop(c, sid):
    now=datetime.now().isoformat(timespec='seconds')
    items=[('Rice','kg',80,60),('Wheat flour','kg',45,42),('Cooking oil','litre',30,150),('Biscuits','packet',120,10),('Sugar','kg',55,45)]
    c.executemany('INSERT INTO products(shop_id,name,unit,stock,price,updated_at) VALUES(?,?,?,?,?,?)',[(sid,*x,now) for x in items])
    # Demo records are clearly labelled and belong only to the newly created shop.
    today=date.today(); rows=[('Rice',5,300,9,15),('Biscuits',20,200,10,5),('Cooking oil',2,300,11,20),('Wheat flour',5,210,12,10),('Sugar',4,180,13,0)]
    c.executemany('INSERT INTO sales(shop_id,product_id,product_name,quantity,amount,created_at) VALUES(?,(SELECT id FROM products WHERE shop_id=? AND name=?),?,?,?,?)',[(sid,sid,n,n,q,a,datetime.combine(today,datetime.min.time()).replace(hour=h,minute=m).isoformat(timespec='seconds')) for n,q,a,h,m in rows])
    ex=[('Packaging supplies',450,9,30),('Local delivery',300,11,45),('Cleaning supplies',200,13,15)]
    c.executemany('INSERT INTO expenses(shop_id,description,amount,created_at) VALUES(?,?,?,?)',[(sid,d,a,datetime.combine(today,datetime.min.time()).replace(hour=h,minute=m).isoformat(timespec='seconds')) for d,a,h,m in ex])

@app.get('/api/health')
def health(): return {'status':'ok','app':'VyapaarAI','version':'2.0.0'}

@app.post('/api/auth/signup')
def signup(p:SignupIn):
    now=datetime.now().isoformat(timespec='seconds')
    with db() as c:
        if c.execute('SELECT 1 FROM users WHERE email=?',(p.email,)).fetchone(): raise HTTPException(409,'An account with this email already exists.')
        cur=c.execute('INSERT INTO shops(name,created_at) VALUES(?,?)',(p.shop_name.strip(),now)); sid=cur.lastrowid
        cur=c.execute('INSERT INTO users(shop_id,name,email,password_hash,created_at) VALUES(?,?,?,?,?)',(sid,p.name.strip(),p.email,pw_hash(p.password),now)); uid=cur.lastrowid
        seed_shop(c,sid)
    user={'id':uid,'shop_id':sid,'name':p.name.strip(),'email':p.email,'shop_name':p.shop_name.strip()}
    return {'access_token':make_token(uid,sid),'token_type':'bearer','user':user}

@app.post('/api/auth/login')
def login(p:LoginIn):
    with db() as c: u=c.execute('SELECT * FROM users WHERE email=?',(p.email,)).fetchone()
    if not u or not pw_verify(p.password,u['password_hash']): raise HTTPException(401,'Email or password is incorrect.')
    user={'id':u['id'],'shop_id':u['shop_id'],'name':u['name'],'email':u['email'],'shop_name':u['shop_name'] if 'shop_name' in u.keys() else ''}
    with db() as c: shop=c.execute('SELECT name FROM shops WHERE id=?',(u['shop_id'],)).fetchone()
    user['shop_name']=shop['name'] if shop else ''
    return {'access_token':make_token(u['id'],u['shop_id']),'token_type':'bearer','user':user}

@app.get('/api/auth/me')
def me(u=Depends(current_user)):
    with db() as c: shop=c.execute('SELECT name FROM shops WHERE id=?',(u['shop_id'],)).fetchone()
    return {**u,'shop_name':shop['name'] if shop else ''}

@app.get('/api/products')
def products(u=Depends(current_user)):
    with db() as c: return [dict(x) for x in c.execute('SELECT * FROM products WHERE shop_id=? ORDER BY name',(u['shop_id'],)).fetchall()]

@app.get('/api/dashboard')
def dashboard(u=Depends(current_user)):
    sid=u['shop_id']; today=date.today().isoformat()
    with db() as c:
        sales=c.execute('SELECT COALESCE(SUM(amount),0) FROM sales WHERE shop_id=? AND date(created_at)=?',(sid,today)).fetchone()[0]
        expenses=c.execute('SELECT COALESCE(SUM(amount),0) FROM expenses WHERE shop_id=? AND date(created_at)=?',(sid,today)).fetchone()[0]
        count=c.execute('SELECT COUNT(*) FROM sales WHERE shop_id=? AND date(created_at)=?',(sid,today)).fetchone()[0]
        low_count=c.execute('SELECT COUNT(*) FROM products WHERE shop_id=? AND stock<=10',(sid,)).fetchone()[0]
        total=c.execute('SELECT COALESCE(SUM(stock*price),0) FROM products WHERE shop_id=?',(sid,)).fetchone()[0]
        recent=c.execute('SELECT * FROM sales WHERE shop_id=? ORDER BY id DESC LIMIT 6',(sid,)).fetchall()
        low=c.execute('SELECT name,stock,unit FROM products WHERE shop_id=? AND stock<=10 ORDER BY stock',(sid,)).fetchall()
    return {'today_sales':round(sales,2),'today_expenses':round(expenses,2),'estimated_net':round(sales-expenses,2),'transactions':count,'low_stock_count':low_count,'inventory_value':round(total,2),'recent_sales':[dict(x) for x in recent],'low_stock':[dict(x) for x in low],'demo_data':True}

@app.post('/api/sales')
def create_sale(p:SaleIn,u=Depends(current_user)):
    sid=u['shop_id']; now=datetime.now().isoformat(timespec='seconds')
    with db() as c:
        product=c.execute('SELECT * FROM products WHERE shop_id=? AND lower(name)=lower(?)',(sid,p.product.strip())).fetchone()
        if not product: raise HTTPException(404,f'{p.product} is not in inventory. Add it first.')
        if product['stock']<p.quantity: raise HTTPException(400,f"Only {product['stock']:g} {product['unit']} of {product['name']} are available.")
        c.execute('UPDATE products SET stock=stock-?,updated_at=? WHERE id=? AND shop_id=?',(p.quantity,now,product['id'],sid))
        cur=c.execute('INSERT INTO sales(shop_id,product_id,product_name,quantity,amount,created_at) VALUES(?,?,?,?,?,?)',(sid,product['id'],product['name'],p.quantity,p.amount,now))
    return {'success':True,'sale_id':cur.lastrowid,'message':'Sale saved and inventory updated.'}

@app.post('/api/products')
def add_stock(p:StockIn,u=Depends(current_user)):
    sid=u['shop_id']; now=datetime.now().isoformat(timespec='seconds')
    with db() as c:
        old=c.execute('SELECT * FROM products WHERE shop_id=? AND lower(name)=lower(?)',(sid,p.product.strip())).fetchone()
        if old: c.execute('UPDATE products SET stock=stock+?,price=?,updated_at=? WHERE id=? AND shop_id=?',(p.quantity,p.price,now,old['id'],sid))
        else: c.execute('INSERT INTO products(shop_id,name,unit,stock,price,updated_at) VALUES(?,?,?,?,?,?)',(sid,p.product.strip(),p.unit,p.quantity,p.price,now))
    return {'success':True,'message':f'{p.quantity:g} {p.unit} of {p.product} added to inventory.'}

@app.post('/api/expenses')
def add_expense(p:ExpenseIn,u=Depends(current_user)):
    with db() as c: c.execute('INSERT INTO expenses(shop_id,description,amount,created_at) VALUES(?,?,?,?)',(u['shop_id'],p.description,p.amount,datetime.now().isoformat(timespec='seconds')))
    return {'success':True,'message':'Expense recorded.'}

@app.post('/api/payments')
def add_payment(p:PaymentIn,u=Depends(current_user)):
    sid=u['shop_id']; now=datetime.now().isoformat(timespec='seconds')
    with db() as c:
        c.execute('INSERT OR IGNORE INTO customers(shop_id,name,balance) VALUES(?,?,0)',(sid,p.customer.strip()))
        c.execute('UPDATE customers SET balance=MAX(0,balance-?) WHERE shop_id=? AND lower(name)=lower(?)',(p.amount,sid,p.customer.strip()))
        c.execute('INSERT INTO payments(shop_id,customer_name,amount,created_at) VALUES(?,?,?,?)',(sid,p.customer.strip(),p.amount,now))
    return {'success':True,'message':f'Payment of ₹{p.amount:g} recorded for {p.customer}.'}

@app.get('/api/customers')
def customers(u=Depends(current_user)):
    with db() as c: return [dict(x) for x in c.execute('SELECT * FROM customers WHERE shop_id=? ORDER BY name',(u['shop_id'],)).fetchall()]

def find_product(text,sid):
    with db() as c: rows=c.execute('SELECT * FROM products WHERE shop_id=?',(sid,)).fetchall()
    low=text.lower()
    for p in rows:
        if p['name'].lower() in low: return dict(p)
    aliases={'atta':'Wheat flour','flour':'Wheat flour','oil':'Cooking oil','biscuit':'Biscuits'}
    for a,n in aliases.items():
        if re.search(r'\b'+re.escape(a)+r'\b',low):
            for p in rows:
                if p['name'].lower()==n.lower(): return dict(p)
    return None

@app.post('/api/interpret')
def interpret(p:CommandIn,u=Depends(current_user)):
    text=p.text.strip(); low=text.lower(); nums=re.findall(r'\d+(?:\.\d+)?',low); product=find_product(text,u['shop_id'])
    if any(w in low for w in ['sold','sale','sell','becha','बेचा']) and product and len(nums)>=2:
        qty,amount=float(nums[0]),float(nums[1]); return {'intent':'sale','requires_confirmation':True,'data':{'product':product['name'],'quantity':qty,'unit':product['unit'],'amount':amount},'reply':f'I understood: {qty:g} {product["unit"]} of {product["name"]} for ₹{amount:g}. Please confirm.'}
    if any(w in low for w in ['add stock','restock','add ','stock add']) and product and nums:
        qty=float(nums[0]); return {'intent':'stock','requires_confirmation':True,'data':{'product':product['name'],'quantity':qty,'unit':product['unit'],'price':product['price']},'reply':f'Add {qty:g} {product["unit"]} of {product["name"]} to stock?'}
    if any(w in low for w in ['spent','expense','paid for','खर्च']) and nums:
        amount=float(nums[-1]); desc=re.sub(r'\d+(?:\.\d+)?','',text).strip() or 'General expense'; return {'intent':'expense','requires_confirmation':True,'data':{'description':desc,'amount':amount},'reply':f'Record an expense of ₹{amount:g} for {desc}?'}
    return {'intent':'question','requires_confirmation':False,'data':{},'reply':"I couldn't confidently identify a transaction. Try: 'I sold 5 kg rice for 300 rupees.'"}

@app.post('/api/assistant')
def assistant(p:AskIn,u=Depends(current_user)):
    q=p.question.strip().lower(); sid=u['shop_id']
    with db() as c:
        today=date.today().isoformat(); sales=c.execute('SELECT COALESCE(SUM(amount),0),COUNT(*) FROM sales WHERE shop_id=? AND date(created_at)=?',(sid,today)).fetchone(); expenses=c.execute('SELECT COALESCE(SUM(amount),0) FROM expenses WHERE shop_id=? AND date(created_at)=?',(sid,today)).fetchone()[0]; products=c.execute('SELECT name,stock,unit FROM products WHERE shop_id=? ORDER BY stock ASC',(sid,)).fetchall()
    low=[x for x in products if x['stock']<=10]
    if any(k in q for k in ['today','sale','revenue','sold','earning','earn']): return {'answer':f"Today's recorded sales are ₹{sales[0]:,.2f} across {sales[1]} transactions. Recorded expenses are ₹{expenses:,.2f}. The estimated amount after these expenses is ₹{sales[0]-expenses:,.2f}."}
    if any(k in q for k in ['low','running out','reorder','shortage']): return {'answer':'Low-stock items: '+(', '.join(f"{x['name']} ({x['stock']:g} {x['unit']})" for x in low) if low else 'No products are below the low-stock threshold.')}
    if any(k in q for k in ['stock','inventory','available','product']): return {'answer':'Current inventory: '+', '.join(f"{x['name']}: {x['stock']:g} {x['unit']}" for x in products)+'.'}
    if any(k in q for k in ['expense','spent','cost']): return {'answer':f"Today's recorded expenses total ₹{expenses:,.2f}."}
    return {'answer':"I can answer questions about your shop's saved sales, inventory, low-stock items and expenses."}
