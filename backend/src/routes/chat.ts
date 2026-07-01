import { Router, Request, Response } from "express";
import { getHistory, sendMessage, ValidationError } from "../services/chat";

const router = Router();

router.post("/message", async (req: Request, res: Response) => {
  try {
    const { message, sessionId } = req.body ?? {};

    if (typeof message !== "string") {
      res.status(400).json({ error: "message must be a string" });
      return;
    }

    if (sessionId !== undefined && typeof sessionId !== "string") {
      res.status(400).json({ error: "sessionId must be a string" });
      return;
    }

    const result = await sendMessage(message, sessionId);
    res.json(result);
  } catch (err) {
    if (err instanceof ValidationError) {
      res.status(400).json({ error: err.message });
      return;
    }
    console.error("POST /chat/message error:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

router.get("/history/:sessionId", (req: Request, res: Response) => {
  try {
    const { sessionId } = req.params;
    if (!sessionId || typeof sessionId !== "string") {
      res.status(400).json({ error: "sessionId is required" });
      return;
    }

    const messages = getHistory(sessionId).map((m) => ({
      id: m.id,
      sender: m.sender,
      text: m.text,
      timestamp: m.created_at,
    }));

    res.json({ sessionId, messages });
  } catch (err) {
    console.error("GET /chat/history error:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
