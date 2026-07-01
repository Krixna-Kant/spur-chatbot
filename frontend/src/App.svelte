<script lang="ts">
  import { onMount, tick } from "svelte";
  import {
    fetchHistory,
    getSessionId,
    sendMessage,
    setSessionId,
    type ChatMessage,
  } from "./lib/api";

  let messages: ChatMessage[] = $state([]);
  let input = $state("");
  let loading = $state(false);
  let sessionId = $state<string | null>(null);
  let error = $state<string | null>(null);
  let messagesEl: HTMLDivElement | undefined = $state();

  async function scrollToBottom() {
    await tick();
    if (messagesEl) {
      messagesEl.scrollTop = messagesEl.scrollHeight;
    }
  }

  onMount(async () => {
    const saved = getSessionId();
    if (saved) {
      sessionId = saved;
      try {
        messages = await fetchHistory(saved);
        await scrollToBottom();
      } catch {
        // stale session — start fresh
        sessionId = null;
      }
    }
  });

  async function handleSend() {
    const text = input.trim();
    if (!text || loading) return;

    error = null;
    input = "";
    loading = true;

    const optimistic: ChatMessage = {
      id: `temp-${Date.now()}`,
      sender: "user",
      text,
      timestamp: new Date().toISOString(),
    };
    messages = [...messages, optimistic];
    await scrollToBottom();

    try {
      const result = await sendMessage(text, sessionId);
      sessionId = result.sessionId;
      setSessionId(result.sessionId);

      const aiMsg: ChatMessage = {
        id: `ai-${Date.now()}`,
        sender: "ai",
        text: result.reply,
        timestamp: new Date().toISOString(),
      };
      messages = [...messages, aiMsg];
    } catch (err) {
      error = err instanceof Error ? err.message : "Something went wrong";
      messages = messages.filter((m) => m.id !== optimistic.id);
      input = text;
    } finally {
      loading = false;
      await scrollToBottom();
    }
  }

  function handleKeydown(e: KeyboardEvent) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  }

  function formatTime(ts: string) {
    return new Date(ts).toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
    });
  }
</script>

<div class="chat-widget">
  <header class="header">
    <div class="avatar">B</div>
    <div>
      <h1>Bloom & Co. Support</h1>
      <p class="status">
        {#if loading}
          <span class="typing">Agent is typing…</span>
        {:else}
          Online · Mon–Fri 9 AM – 6 PM EST
        {/if}
      </p>
    </div>
  </header>

  <div class="messages" bind:this={messagesEl}>
    {#if messages.length === 0}
      <div class="welcome">
        <p>Hi! 👋 I'm the Bloom & Co. support agent.</p>
        <p class="hint">Ask about shipping, returns, or support hours.</p>
        <div class="suggestions">
          {#each ["What's your return policy?", "Do you ship to USA?", "What are your support hours?"] as q}
            <button
              class="suggestion"
              onclick={() => {
                input = q;
                handleSend();
              }}
              disabled={loading}
            >
              {q}
            </button>
          {/each}
        </div>
      </div>
    {/if}

    {#each messages as msg (msg.id)}
      <div class="message-row" class:user={msg.sender === "user"}>
        <div class="bubble" class:user={msg.sender === "user"}>
          {msg.text}
        </div>
        <span class="time">{formatTime(msg.timestamp)}</span>
      </div>
    {/each}

    {#if loading}
      <div class="message-row">
        <div class="bubble typing-bubble">
          <span class="dot"></span>
          <span class="dot"></span>
          <span class="dot"></span>
        </div>
      </div>
    {/if}
  </div>

  {#if error}
    <div class="error-banner">{error}</div>
  {/if}

  <footer class="input-area">
    <textarea
      bind:value={input}
      onkeydown={handleKeydown}
      placeholder="Type your message…"
      rows="1"
      disabled={loading}
      maxlength="4000"
    ></textarea>
    <button onclick={handleSend} disabled={loading || !input.trim()}>
      Send
    </button>
  </footer>
</div>

<style>
  .chat-widget {
    width: 100%;
    max-width: 420px;
    height: 600px;
    max-height: 90vh;
    background: var(--surface);
    border-radius: var(--radius);
    box-shadow: var(--shadow);
    display: flex;
    flex-direction: column;
    overflow: hidden;
    border: 1px solid var(--border);
  }

  .header {
    display: flex;
    align-items: center;
    gap: 0.75rem;
    padding: 1rem 1.25rem;
    border-bottom: 1px solid var(--border);
    background: var(--surface);
  }

  .avatar {
    width: 40px;
    height: 40px;
    border-radius: 50%;
    background: var(--primary);
    color: white;
    display: flex;
    align-items: center;
    justify-content: center;
    font-weight: 600;
    font-size: 1.1rem;
    flex-shrink: 0;
  }

  h1 {
    font-size: 0.95rem;
    font-weight: 600;
  }

  .status {
    font-size: 0.75rem;
    color: var(--text-muted);
    margin-top: 2px;
  }

  .typing {
    color: var(--primary);
  }

  .messages {
    flex: 1;
    overflow-y: auto;
    padding: 1rem;
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
  }

  .welcome {
    text-align: center;
    color: var(--text-muted);
    font-size: 0.875rem;
    padding: 2rem 0.5rem;
  }

  .welcome p {
    margin-bottom: 0.5rem;
  }

  .hint {
    font-size: 0.8rem;
    margin-bottom: 1rem !important;
  }

  .suggestions {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
  }

  .suggestion {
    background: var(--ai-bg);
    border: 1px solid var(--border);
    border-radius: 20px;
    padding: 0.5rem 1rem;
    font-size: 0.8rem;
    cursor: pointer;
    color: var(--text);
    transition: background 0.15s;
  }

  .suggestion:hover:not(:disabled) {
    background: #e8ebf0;
  }

  .suggestion:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }

  .message-row {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    max-width: 85%;
  }

  .message-row.user {
    align-self: flex-end;
    align-items: flex-end;
  }

  .bubble {
    padding: 0.6rem 0.9rem;
    border-radius: 16px;
    border-bottom-left-radius: 4px;
    background: var(--ai-bg);
    color: var(--ai-text);
    font-size: 0.875rem;
    line-height: 1.45;
    white-space: pre-wrap;
    word-break: break-word;
  }

  .bubble.user {
    background: var(--user-bg);
    color: var(--user-text);
    border-bottom-left-radius: 16px;
    border-bottom-right-radius: 4px;
  }

  .time {
    font-size: 0.65rem;
    color: var(--text-muted);
    margin-top: 0.25rem;
    padding: 0 0.25rem;
  }

  .typing-bubble {
    display: flex;
    gap: 4px;
    padding: 0.75rem 1rem;
  }

  .dot {
    width: 7px;
    height: 7px;
    border-radius: 50%;
    background: var(--text-muted);
    animation: bounce 1.2s infinite;
  }

  .dot:nth-child(2) {
    animation-delay: 0.2s;
  }
  .dot:nth-child(3) {
    animation-delay: 0.4s;
  }

  @keyframes bounce {
    0%,
    60%,
    100% {
      transform: translateY(0);
      opacity: 0.4;
    }
    30% {
      transform: translateY(-4px);
      opacity: 1;
    }
  }

  .error-banner {
    background: #fef2f2;
    color: var(--error);
    font-size: 0.8rem;
    padding: 0.5rem 1rem;
    border-top: 1px solid #fecaca;
  }

  .input-area {
    display: flex;
    gap: 0.5rem;
    padding: 0.75rem 1rem;
    border-top: 1px solid var(--border);
    background: var(--surface);
  }

  textarea {
    flex: 1;
    border: 1px solid var(--border);
    border-radius: 20px;
    padding: 0.6rem 1rem;
    font-family: inherit;
    font-size: 0.875rem;
    resize: none;
    outline: none;
    line-height: 1.4;
    max-height: 100px;
    transition: border-color 0.15s;
  }

  textarea:focus {
    border-color: var(--primary);
  }

  textarea:disabled {
    opacity: 0.6;
    background: var(--bg);
  }

  button {
    background: var(--primary);
    color: white;
    border: none;
    border-radius: 20px;
    padding: 0 1.25rem;
    font-size: 0.875rem;
    font-weight: 500;
    cursor: pointer;
    transition: background 0.15s;
    white-space: nowrap;
  }

  button:hover:not(:disabled) {
    background: var(--primary-hover);
  }

  button:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }
</style>
