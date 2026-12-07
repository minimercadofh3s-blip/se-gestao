import "server-only";
// "Contexto do robô": quando uma mensagem chega pelo WhatsApp de um número autorizado, o SE Gestão trabalha
// em nome da loja configurada (WHATSAPP_LOJA_ID), sem navegador nem login. Fora dele, nada muda.
import { AsyncLocalStorage } from "node:async_hooks";
import type { Loja } from "./dados";

export const robo = new AsyncLocalStorage<{ loja: Loja; email: string }>();
