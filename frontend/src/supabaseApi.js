
import { supabase } from "./supabaseClient";

// --------------------------------------------------
// COMMON HELPERS
// --------------------------------------------------

const response = (data, error = null) => ({
  ok: !error,
  json: async () =>
    error
      ? { detail: error.message || String(error) }
      : data
});

function throwIfError(error) {
  if (!error) return;

  console.error("Supabase details:", {
    message: error.message,
    code: error.code,
    details: error.details,
    hint: error.hint
  });

  throw new Error(
    [
      error.message,
      error.details,
      error.hint,
      error.code ? `Code: ${error.code}` : ""
    ]
      .filter(Boolean)
      .join(" | ")
  );
}

// --------------------------------------------------
// CREATE OR REPAIR SHOP WORKSPACE
// --------------------------------------------------

async function ensureShopWorkspace(
  user,
  signupName = "",
  signupShopName = ""
) {
  if (!user) {
    throw new Error("No authenticated user found.");
  }

  const metadata = user.user_metadata || {};

  const ownerName =
    signupName ||
    metadata.full_name ||
    user.email?.split("@")[0] ||
    "Shop Owner";

  const shopName =
    signupShopName ||
    metadata.shop_name ||
    "My Shop";

  // 1. Find existing shop
  const { data: existingShop, error: findError } =
    await supabase
      .from("shops")
      .select("id, name")
      .eq("owner_id", user.id)
      .maybeSingle();

  throwIfError(findError);

  let shop = existingShop;

  // 2. Create shop if it doesn't exist
  if (!shop) {
    const { data: newShop, error: createError } =
      await supabase
        .from("shops")
        .insert({
          owner_id: user.id,
          name: shopName
        })
        .select("id, name")
        .single();

    throwIfError(createError);

    if (!newShop) {
      throw new Error("Supabase did not return the newly created shop.");
    }

    shop = newShop;
  }

  // 3. Create or update profile
  const { error: profileError } =
    await supabase
      .from("profiles")
      .upsert(
        {
          id: user.id,
          shop_id: shop.id,
          full_name: ownerName,
          email: user.email || ""
        },
        {
          onConflict: "id"
        }
      );

  throwIfError(profileError);

  // 4. Read existing products
  const { data: existingProducts, error: readError } =
    await supabase
      .from("products")
      .select("name")
      .eq("shop_id", shop.id);

  throwIfError(readError);

  const existingNames = new Set(
    (existingProducts || []).map(item =>
      item.name.toLowerCase()
    )
  );

  // 5. Starter products
  const starterProducts = [
    { name: "Rice", unit: "kg", stock: 80, price: 60 },
    { name: "Wheat flour", unit: "kg", stock: 45, price: 42 },
    { name: "Cooking oil", unit: "litre", stock: 30, price: 150 },
    { name: "Biscuits", unit: "packet", stock: 120, price: 10 },
    { name: "Sugar", unit: "kg", stock: 55, price: 45 }
  ];

  const missingProducts = starterProducts
    .filter(item => !existingNames.has(item.name.toLowerCase()))
    .map(item => ({
      ...item,
      shop_id: shop.id
    }));

  // 6. Insert missing products
  if (missingProducts.length > 0) {
    const { error: insertError } =
      await supabase
        .from("products")
        .insert(missingProducts);

    throwIfError(insertError);
  }

  return {
    user,
    shop,
    ownerName
  };
}

// --------------------------------------------------
// GET AUTHENTICATED SHOP
// --------------------------------------------------

async function getShop() {
  const {
    data: { user },
    error
  } = await supabase.auth.getUser();

  throwIfError(error);

  if (!user) {
    throw new Error("Session expired. Please sign in again.");
  }

  const workspace = await ensureShopWorkspace(user);

  return {
    user,
    shop: workspace.shop
  };
}

// --------------------------------------------------
// MAIN API
// --------------------------------------------------

export async function apiFetch(path, options = {}) {
  try {
    const method = (options.method || "GET").toUpperCase();

    const body = options.body
      ? JSON.parse(options.body)
      : {};

    // ----------------------------------------------
    // SIGNUP
    // ----------------------------------------------

    if (path === "/auth/signup" && method === "POST") {
      const { data, error } = await supabase.auth.signUp({
        email: body.email,
        password: body.password,
        options: {
          data: {
            full_name: body.name,
            shop_name: body.shop_name
          }
        }
      });

      throwIfError(error);

      if (!data.session || !data.user) {
        return response({
          message:
            "Account created. Please confirm your email, then sign in."
        });
      }

      const workspace = await ensureShopWorkspace(
        data.user,
        body.name,
        body.shop_name
      );

      return response({
        access_token: data.session.access_token,
        user: {
          id: data.user.id,
          name: workspace.ownerName,
          email: data.user.email,
          shop_name: workspace.shop.name
        }
      });
    }

    // ----------------------------------------------
    // LOGIN
    // ----------------------------------------------

    if (path === "/auth/login" && method === "POST") {
      const { data, error } =
        await supabase.auth.signInWithPassword({
          email: body.email,
          password: body.password
        });

      throwIfError(error);

      const workspace = await ensureShopWorkspace(data.user);

      return response({
        access_token: data.session.access_token,
        user: {
          id: data.user.id,
          name: workspace.ownerName,
          email: data.user.email,
          shop_name: workspace.shop.name
        }
      });
    }

    // ----------------------------------------------
    // CURRENT USER
    // ----------------------------------------------

    if (path === "/auth/me") {
      const { user, shop } = await getShop();

      const { data: profile, error } =
        await supabase
          .from("profiles")
          .select("full_name")
          .eq("id", user.id)
          .maybeSingle();

      throwIfError(error);

      return response({
        id: user.id,
        name: profile?.full_name || "",
        email: user.email,
        shop_name: shop.name
      });
    }

    // All other routes require an authenticated shop.
    const { shop } = await getShop();
    const shopId = shop.id;

    // ----------------------------------------------
    // GET PRODUCTS
    // ----------------------------------------------

    if (path === "/products" && method === "GET") {
      const { data, error } =
        await supabase
          .from("products")
          .select("*")
          .eq("shop_id", shopId)
          .order("name");

      throwIfError(error);

      return response(data || []);
    }

    // ----------------------------------------------
    // DASHBOARD
    // ----------------------------------------------

    if (path === "/dashboard") {
      const start = new Date();
      start.setHours(0, 0, 0, 0);

      const { data: sales, error: salesError } =
        await supabase
          .from("sales")
          .select("*")
          .eq("shop_id", shopId)
          .gte("created_at", start.toISOString())
          .order("created_at", { ascending: false });

      throwIfError(salesError);

      const { data: expenses, error: expensesError } =
        await supabase
          .from("expenses")
          .select("amount")
          .eq("shop_id", shopId)
          .gte("created_at", start.toISOString());

      throwIfError(expensesError);

      const { data: products, error: productsError } =
        await supabase
          .from("products")
          .select("*")
          .eq("shop_id", shopId);

      throwIfError(productsError);

      const safeSales = sales || [];
      const safeExpenses = expenses || [];
      const safeProducts = products || [];

      const todaySales = safeSales.reduce(
        (total, item) => total + Number(item.amount),
        0
      );

      const todayExpenses = safeExpenses.reduce(
        (total, item) => total + Number(item.amount),
        0
      );

      const lowStock = safeProducts.filter(
        item => Number(item.stock) <= 10
      );

      return response({
        today_sales: todaySales,
        today_expenses: todayExpenses,
        estimated_net: todaySales - todayExpenses,
        transactions: safeSales.length,
        low_stock_count: lowStock.length,

        inventory_value: safeProducts.reduce(
          (total, item) =>
            total + Number(item.stock) * Number(item.price),
          0
        ),

        recent_sales: safeSales.slice(0, 6),
        low_stock: lowStock,
        demo_data: false
      });
    }

    // ----------------------------------------------
    // ADD / UPDATE STOCK
    // ----------------------------------------------

    if (path === "/products" && method === "POST") {
      if (!body.product || Number(body.quantity) <= 0) {
        throw new Error("Enter a product name and positive quantity.");
      }

      const { data: existing, error: findError } =
        await supabase
          .from("products")
          .select("*")
          .eq("shop_id", shopId)
          .ilike("name", body.product)
          .maybeSingle();

      throwIfError(findError);

      let result;

      if (existing) {
        result = await supabase
          .from("products")
          .update({
            stock:
              Number(existing.stock) + Number(body.quantity),
            price: Number(body.price ?? existing.price),
            updated_at: new Date().toISOString()
          })
          .eq("id", existing.id)
          .eq("shop_id", shopId);
      } else {
        result = await supabase
          .from("products")
          .insert({
            shop_id: shopId,
            name: body.product,
            unit: body.unit || "unit",
            stock: Number(body.quantity),
            price: Number(body.price || 0)
          });
      }

      throwIfError(result.error);

      return response({
        success: true,
        message: "Inventory updated successfully."
      });
    }

    // ----------------------------------------------
    // RECORD SALE
    // ----------------------------------------------

    if (path === "/sales" && method === "POST") {
      const { data: product, error: productError } =
        await supabase
          .from("products")
          .select("*")
          .eq("shop_id", shopId)
          .ilike("name", body.product)
          .maybeSingle();

      throwIfError(productError);

      if (!product) {
        throw new Error("Product not found in inventory.");
      }

      if (
        Number(body.quantity) <= 0 ||
        Number(body.amount) <= 0
      ) {
        throw new Error("Quantity and amount must be positive.");
      }

      if (Number(product.stock) < Number(body.quantity)) {
        throw new Error(
          `Only ${product.stock} ${product.unit} available.`
        );
      }

      // Basic implementation for testing.
      // This is not an atomic database transaction.
      const { error: stockError } =
        await supabase
          .from("products")
          .update({
            stock:
              Number(product.stock) - Number(body.quantity),
            updated_at: new Date().toISOString()
          })
          .eq("id", product.id)
          .eq("shop_id", shopId);

      throwIfError(stockError);

      const { error: saleError } =
        await supabase
          .from("sales")
          .insert({
            shop_id: shopId,
            product_id: product.id,
            product_name: product.name,
            quantity: Number(body.quantity),
            amount: Number(body.amount)
          });

      throwIfError(saleError);

      return response({
        success: true,
        message: "Sale recorded successfully."
      });
    }

    // ----------------------------------------------
    // EXPENSES
    // ----------------------------------------------

    if (path === "/expenses" && method === "POST") {
      const { error } =
        await supabase
          .from("expenses")
          .insert({
            shop_id: shopId,
            description: body.description,
            amount: Number(body.amount)
          });

      throwIfError(error);

      return response({
        success: true,
        message: "Expense recorded successfully."
      });
    }

    // ----------------------------------------------
    // CUSTOMERS
    // ----------------------------------------------

    if (path === "/customers" && method === "GET") {
      const { data, error } =
        await supabase
          .from("customers")
          .select("*")
          .eq("shop_id", shopId)
          .order("name");

      throwIfError(error);

      return response(data || []);
    }

    // ----------------------------------------------
    // VOICE COMMAND INTERPRETATION
    // ----------------------------------------------

    if (path === "/interpret" && method === "POST") {
      const text = String(body.text || "");
      const lower = text.toLowerCase();

      const { data: products, error } =
        await supabase
          .from("products")
          .select("*")
          .eq("shop_id", shopId);

      throwIfError(error);

      const product = (products || []).find(item =>
        lower.includes(item.name.toLowerCase())
      );

      const numbers =
        lower.match(/\d+(?:\.\d+)?/g)?.map(Number) || [];

      if (
        product &&
        numbers.length >= 2 &&
        /\b(sold|sell|sale)\b/.test(lower)
      ) {
        return response({
          intent: "sale",
          reply:
            `I understood ${numbers[0]} ${product.unit} of ${product.name} for ₹${numbers[1]}. Please confirm.`,
          data: {
            product: product.name,
            quantity: numbers[0],
            amount: numbers[1]
          }
        });
      }

      if (
        product &&
        numbers.length >= 1 &&
        /\b(add stock|restock)\b/.test(lower)
      ) {
        return response({
          intent: "stock",
          reply:
            `Add ${numbers[0]} ${product.unit} of ${product.name} to stock?`,
          data: {
            product: product.name,
            quantity: numbers[0],
            unit: product.unit,
            price: product.price
          }
        });
      }

      if (
        numbers.length >= 1 &&
        /\b(spent|expense|paid for)\b/.test(lower)
      ) {
        return response({
          intent: "expense",
          reply:
            `Record an expense of ₹${numbers[numbers.length - 1]}?`,
          data: {
            description: text,
            amount: numbers[numbers.length - 1]
          }
        });
      }

      throw new Error(
        "I couldn't understand that command. Try: I sold 5 kg rice for 300 rupees."
      );
    }

    // ----------------------------------------------
    // AI ASSISTANT
    // ----------------------------------------------

    if (path === "/assistant" && method === "POST") {
      const question =
        String(body.question || "").toLowerCase();

      if (question.includes("sale")) {
        return response({
          answer:
            "Open your Overview dashboard to see your saved sales."
        });
      }

      if (
        question.includes("stock") ||
        question.includes("inventory")
      ) {
        const { data: items, error } =
          await supabase
            .from("products")
            .select("name,stock,unit")
            .eq("shop_id", shopId);

        throwIfError(error);

        const low = (items || []).filter(
          item => Number(item.stock) <= 10
        );

        return response({
          answer: low.length
            ? "Low stock: " +
              low.map(
                item =>
                  `${item.name} (${item.stock} ${item.unit})`
              ).join(", ")
            : "No products are currently below the low-stock threshold."
        });
      }

      return response({
        answer:
          "Your business records are stored in your Supabase shop workspace."
      });
    }

    throw new Error(`Unsupported API route: ${path}`);

  } catch (error) {
    console.error("Supabase API error:", error);

    return response(null, error);
  }
}
