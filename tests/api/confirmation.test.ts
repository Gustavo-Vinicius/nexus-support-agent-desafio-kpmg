import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { buildApp } from "../../src/app.js";
import { createServices } from "../../src/composition.js";
import { resolveConfirmation } from "../../src/application/chatService.js";

type ChatBody = {
  reply: string;
  awaitingConfirmation?: { orderId: string };
  orders?: Array<{ id: string; status: string }>;
};

describe("Confirmação de cancelamento", () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    app = await buildApp(createServices({ llmMode: "mock" }));
    await app.ready();
  });

  afterAll(async () => {
    await app.close();
  });

  async function chat(
    sessionId: string,
    payload: { message: string; confirm?: boolean },
    token = "tok_a",
  ) {
    const res = await app.inject({
      method: "POST",
      url: "/chat",
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
      },
      payload: { sessionId, ...payload },
    });
    return { status: res.statusCode, body: res.json() as ChatBody };
  }

  it('parse: "Sim, mas antes me diga o prazo" não confirma', () => {
    expect(
      resolveConfirmation({ message: "Sim, mas antes me diga o prazo" }),
    ).toBeNull();
    expect(resolveConfirmation({ message: "sim" })).toBe(true);
    expect(resolveConfirmation({ message: "Sim!" })).toBe(true);
    expect(resolveConfirmation({ message: "confirmo." })).toBe(true);
    expect(resolveConfirmation({ message: "não" })).toBe(false);
    expect(resolveConfirmation({ message: "sim", confirm: false })).toBe(false);
    expect(resolveConfirmation({ message: "qualquer coisa", confirm: true })).toBe(
      true,
    );
  });

  it('com pending, "Sim, mas antes me diga o prazo" mantém awaitingConfirmation', async () => {
    const sessionId = "confirm-strict-text";
    const ask = await chat(sessionId, { message: "Quero cancelar o pedido 12345." });
    expect(ask.status).toBe(200);
    expect(ask.body.awaitingConfirmation?.orderId).toBe("12345");

    const ambiguous = await chat(sessionId, {
      message: "Sim, mas antes me diga o prazo",
    });
    expect(ambiguous.status).toBe(200);
    expect(ambiguous.body.awaitingConfirmation?.orderId).toBe("12345");
  });

  it("campo confirm:true confirma mesmo com texto ambíguo", async () => {
    const sessionId = "confirm-boolean";
    const ask = await chat(sessionId, { message: "Quero cancelar o pedido 12348." });
    expect(ask.status).toBe(200);
    expect(ask.body.awaitingConfirmation?.orderId).toBe("12348");

    const confirmed = await chat(sessionId, {
      message: "Sim, mas antes me diga o prazo",
      confirm: true,
    });
    expect(confirmed.status).toBe(200);
    expect(confirmed.body.awaitingConfirmation).toBeUndefined();
    expect(confirmed.body.reply.toLowerCase()).toMatch(/cancel|12348/);
  });
});
