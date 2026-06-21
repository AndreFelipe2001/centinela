import amqp, { type Channel, type ConsumeMessage } from "amqplib";

import type { BrokerMessageMap, MessageBroker } from "../../shared/src/platform.js";

export class RabbitMqMessageBroker implements MessageBroker {
  private constructor(private readonly channel: Channel, private readonly exchange: string) {}

  static async connect(url: string, exchange = "scraping.platform"): Promise<RabbitMqMessageBroker> {
    const connection = await amqp.connect(url);
    const channel = await connection.createChannel();
    await channel.assertExchange(exchange, "topic", { durable: true });

    const broker = new RabbitMqMessageBroker(channel, exchange);
    process.on("beforeExit", async () => {
      await channel.close().catch(() => undefined);
      await connection.close().catch(() => undefined);
    });
    return broker;
  }

  async publish<T extends keyof BrokerMessageMap>(topic: T, message: BrokerMessageMap[T]): Promise<void> {
    this.channel.publish(this.exchange, topic, Buffer.from(JSON.stringify(message)), {
      contentType: "application/json",
      persistent: true
    });
  }

  subscribe<T extends keyof BrokerMessageMap>(
    topic: T,
    handler: (message: BrokerMessageMap[T]) => Promise<void> | void
  ): () => void {
    const queueName = `${this.exchange}.${topic}.${Math.random().toString(36).slice(2)}`;
    let consumerTag = "";

    void (async () => {
      await this.channel.assertQueue(queueName, { durable: false, autoDelete: true });
      await this.channel.bindQueue(queueName, this.exchange, topic);
      const result = await this.channel.consume(queueName, async (payload: ConsumeMessage | null) => {
        if (!payload) {
          return;
        }
        try {
          const parsed = JSON.parse(payload.content.toString()) as BrokerMessageMap[T];
          await handler(parsed);
          this.channel.ack(payload);
        } catch (error) {
          this.channel.nack(payload, false, true);
          console.error(`RabbitMQ handler failed for ${String(topic)}`, error);
        }
      });
      consumerTag = result.consumerTag;
    })();

    return () => {
      if (consumerTag) {
        void this.channel.cancel(consumerTag);
      }
      void this.channel.deleteQueue(queueName);
    };
  }
}
