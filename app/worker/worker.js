const { SQSClient, ReceiveMessageCommand, DeleteMessageCommand } = require("@aws-sdk/client-sqs");
const { Pool } = require("pg");

const AWS_REGION = process.env.AWS_REGION || "us-east-1";
const QUEUE_URL = process.env.SQS_QUEUE_URL;
const POLL_WAIT_SECONDS = Number(process.env.POLL_WAIT_SECONDS || 20);

const sqs = new SQSClient({ region: AWS_REGION });
const pool = process.env.DATABASE_URL
  ? new Pool({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } })
  : null;

async function processMessage(msg) {
  const payload = JSON.parse(msg.Body || "{}");
  console.log("Processing order message:", payload);

  // Simulate payment/fulfillment work
  await new Promise((resolve) => setTimeout(resolve, 1500));

  if (pool && payload.orderId) {
    await pool.query("UPDATE orders SET status = 'PROCESSED' WHERE id = $1", [payload.orderId]);
  }

  await sqs.send(
    new DeleteMessageCommand({
      QueueUrl: QUEUE_URL,
      ReceiptHandle: msg.ReceiptHandle
    })
  );
  console.log("Completed and deleted message:", msg.MessageId);
}

async function pollLoop() {
  if (!QUEUE_URL) {
    console.error("SQS_QUEUE_URL is required");
    process.exit(1);
  }
  console.log("Worker polling queue:", QUEUE_URL);
  while (true) {
    try {
      const resp = await sqs.send(
        new ReceiveMessageCommand({
          QueueUrl: QUEUE_URL,
          MaxNumberOfMessages: 5,
          WaitTimeSeconds: POLL_WAIT_SECONDS
        })
      );
      const messages = resp.Messages || [];
      for (const msg of messages) {
        await processMessage(msg);
      }
    } catch (err) {
      console.error("Worker polling error:", err);
      await new Promise((resolve) => setTimeout(resolve, 3000));
    }
  }
}

pollLoop();