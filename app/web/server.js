const express = require("express");
const { Pool } = require("pg");
const { createClient } = require("redis");
const { SQSClient, SendMessageCommand } = require("@aws-sdk/client-sqs");

const app = express();
app.use(express.json());

const PORT = process.env.PORT || 8080;
const AWS_REGION = process.env.AWS_REGION || "us-east-1";
const QUEUE_URL = process.env.SQS_QUEUE_URL || "";
const REDIS_URL = process.env.REDIS_URL || "";

const pool = process.env.DATABASE_URL
  ? new Pool({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } })
  : null;

const redisClient = REDIS_URL ? createClient({ url: REDIS_URL }) : null;
if (redisClient) {
  redisClient.on("error", (err) => console.error("Redis client error:", err));
  redisClient.connect().catch((err) => console.error("Redis connect failed:", err));
}

const sqsClient = new SQSClient({ region: AWS_REGION });

const sampleCatalog = [
  { id: 1, name: "Mechanical DevOps Keyboard", price: 129.0 },
  { id: 2, name: "USB-C Dual Monitor Dock", price: 189.0 },
  { id: 3, name: "Ergonomic Desk Mat", price: 34.0 }
];

async function initDb() {
  if (!pool) return;
  await pool.query(`
    CREATE TABLE IF NOT EXISTS orders (
      id SERIAL PRIMARY KEY,
      item_id INT NOT NULL,
      item_name TEXT NOT NULL,
      quantity INT NOT NULL,
      status TEXT NOT NULL DEFAULT 'QUEUED',
      created_at TIMESTAMPTZ DEFAULT NOW()
    );
  `);
}

app.get("/health", (req, res) => {
  res.status(200).json({ status: "ok", service: "web" });
});

app.get("/products", async (req, res) => {
  const cacheKey = "catalog:products:v1";
  try {
    if (redisClient && redisClient.isOpen) {
      const cached = await redisClient.get(cacheKey);
      if (cached) {
        return res.status(200).json({ source: "cache", products: JSON.parse(cached) });
      }
    }

    let products = sampleCatalog;
    if (pool) {
      await initDb();
      products = sampleCatalog;
    }

    if (redisClient && redisClient.isOpen) {
      await redisClient.setEx(cacheKey, 60, JSON.stringify(products));
    }

    return res.status(200).json({ source: "origin", products });
  } catch (err) {
    console.error("GET /products error:", err);
    return res.status(500).json({ error: "Failed to fetch products" });
  }
});

app.post("/orders", async (req, res) => {
  const itemId = Number(req.body.itemId || 1);
  const quantity = Number(req.body.quantity || 1);
  const item = sampleCatalog.find((p) => p.id === itemId) || sampleCatalog[0];

  try {
    let orderId = Date.now();
    if (pool) {
      await initDb();
      const result = await pool.query(
        "INSERT INTO orders (item_id, item_name, quantity, status) VALUES ($1, $2, $3, 'QUEUED') RETURNING id",
        [item.id, item.name, quantity]
      );
      orderId = result.rows[0].id;
    }

    if (QUEUE_URL) {
      await sqsClient.send(
        new SendMessageCommand({
          QueueUrl: QUEUE_URL,
          MessageBody: JSON.stringify({ orderId, itemId: item.id, itemName: item.name, quantity })
        })
      );
    }

    return res.status(202).json({
      message: "Order accepted and queued for processing",
      orderId,
      item: item.name,
      quantity
    });
  } catch (err) {
    console.error("POST /orders error:", err);
    return res.status(500).json({ error: "Failed to create order" });
  }
});

app.listen(PORT, () => {
  console.log(`Web service listening on port ${PORT}`);
});