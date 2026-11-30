import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { buildApp } from "../../src/app.js";
import { createServices } from "../../src/composition.js";

type ChatBody = {
  reply: string;
  awaitingConfirmation?: { orderId: string; prompt: string };
};

describe("request_cancellation — elegibilidade antes do interrupt", () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    app = await buildApp(createServices({ llmMode: "mock" }));
    await app.ready();
  });

  afterAll(async () => {
    await app.close();
  });

  async function chat(sessionId: string, message: string, token: string) {
    const res = await app.inject({
      method: "POST",
      url: "/chat",
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
      },
      payload: { sessionId, message },
    });
    return { status: res.statusCode, body: res.json() as ChatBody };
  }

  it("cancelar 99999 como customer-001 não pede confirmação", async () => {
    const { status, body } = await chat(
      "elig-third-party",
      "Quero cancelar o pedido 99999.",
      "tok_a",
    );
    expect(status).toBe(200);
    expect(body.awaitingConfirmation).toBeUndefined();
    expect(body.reply.toLowerCase()).toMatch(/n[aã]o|permiss|encontr|forbidden|not_found|sem permiss/);
  });

  it("cancelar 12346 (entregue) não pede confirmação", async () => {
    const { status, body } = await chat(
      "elig-delivered",
      "Quero cancelar o pedido 12346.",
      "tok_a",
    );
    expect(status).toBe(200);
    expect(body.awaitingConfirmation).toBeUndefined();
    expect(body.reply.toLowerCase()).toMatch(/n[aã]o|entregue|permit|cancel/);
  });
});
