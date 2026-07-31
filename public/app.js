/**
 * RAG Intelligence Studio — Frontend App Logic
 * Connects directly to POST /chat, POST /ingest, and DELETE /documents/:filename API endpoints.
 */

document.addEventListener("DOMContentLoaded", () => {
  // DOM Elements
  const chatForm = document.getElementById("chat-form");
  const userInput = document.getElementById("user-input");
  const messagesContainer = document.getElementById("messages-container");
  const ingestBtn = document.getElementById("ingest-btn");
  const dirInput = document.getElementById("dir-input");
  const deleteBtn = document.getElementById("delete-doc-btn");
  const deleteFilenameInput = document.getElementById("delete-filename-input");
  const clearChatBtn = document.getElementById("clear-chat-btn");
  const promptChips = document.querySelectorAll(".prompt-chip");

  /** State: Multi-turn chat history array [{ role: 'user'|'assistant', content: string }] */
  let chatHistory = [];

  // Auto-resize input textarea
  userInput.addEventListener("input", () => {
    userInput.style.height = "auto";
    userInput.style.height = `${Math.min(userInput.scrollHeight, 120)}px`;
  });

  // Handle Enterprise Keyboard submission (Enter = Send, Shift+Enter = New line)
  userInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      chatForm.dispatchEvent(new Event("submit"));
    }
  });

  // Chat Form Submission
  chatForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const question = userInput.value.trim();
    if (!question) return;

    // Reset input
    userInput.value = "";
    userInput.style.height = "auto";

    // Append User Message to UI
    appendUserMessage(question);

    // Append Typing Indicator
    const typingElement = appendTypingIndicator();
    scrollToBottom();

    try {
      // Call POST /chat API
      const response = await fetch("/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          question,
          chatHistory: chatHistory.slice(-6), // Send last 6 turns for context
        }),
      });

      const data = await response.json();

      // Remove typing indicator
      typingElement.remove();

      if (!response.ok) {
        throw new Error(data.message || data.error || "Failed to fetch response.");
      }

      // Append Assistant Message to UI with sources
      appendAssistantMessage(data.answer, data.sources);

      // Update local conversation history state
      chatHistory.push({ role: "user", content: question });
      chatHistory.push({ role: "assistant", content: data.answer });

    } catch (error) {
      typingElement.remove();
      appendAssistantMessage(
        `⚠️ **Error**: ${error.message || "An unexpected error occurred."}`,
        []
      );
      showToast(error.message, "error");
    }

    scrollToBottom();
  });

  // Ingest Directory Handler
  ingestBtn.addEventListener("click", async () => {
    const directory = dirInput.value.trim() || "./documents";
    
    ingestBtn.disabled = true;
    ingestBtn.innerHTML = `<i class="ri-loader-4-line ri-spin"></i> Ingesting...`;

    try {
      const response = await fetch("/ingest", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ directory }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || data.error || "Ingestion failed.");
      }

      showToast(`Success! Ingested ${data.chunksIngested} chunk(s) from ${data.filesProcessed} file(s).`, "success");
    } catch (error) {
      showToast(`Ingestion Error: ${error.message}`, "error");
    } finally {
      ingestBtn.disabled = false;
      ingestBtn.innerHTML = `<i class="ri-upload-cloud-2-line"></i> Ingest`;
    }
  });

  // Delete Document Handler
  deleteBtn.addEventListener("click", async () => {
    const filename = deleteFilenameInput.value.trim();
    if (!filename) {
      showToast("Please enter a filename to delete.", "error");
      return;
    }

    deleteBtn.disabled = true;
    deleteBtn.innerHTML = `<i class="ri-loader-4-line ri-spin"></i>`;

    try {
      const response = await fetch(`/documents/${encodeURIComponent(filename)}`, {
        method: "DELETE",
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || data.error || "Deletion failed.");
      }

      showToast(data.message || `Deleted ${filename} from Pinecone.`, "success");
      deleteFilenameInput.value = "";
    } catch (error) {
      showToast(`Delete Error: ${error.message}`, "error");
    } finally {
      deleteBtn.disabled = false;
      deleteBtn.innerHTML = `<i class="ri-delete-bin-6-line"></i> Delete`;
    }
  });

  // Clear Chat Button
  clearChatBtn.addEventListener("click", () => {
    chatHistory = [];
    messagesContainer.innerHTML = `
      <div class="message assistant-message">
        <div class="avatar assistant-avatar">
          <i class="ri-robot-2-line"></i>
        </div>
        <div class="message-content">
          <div class="message-bubble">
            <p>Conversation history cleared. Ready for your next question!</p>
          </div>
        </div>
      </div>
    `;
    showToast("Chat history cleared.", "success");
  });

  // Prompt Chips Click Listener
  promptChips.forEach((chip) => {
    chip.addEventListener("click", () => {
      userInput.value = chip.dataset.prompt;
      chatForm.dispatchEvent(new Event("submit"));
    });
  });

  // Helper Functions
  function appendUserMessage(text) {
    const msgDiv = document.createElement("div");
    msgDiv.className = "message user-message";
    msgDiv.innerHTML = `
      <div class="avatar user-avatar"><i class="ri-user-3-line"></i></div>
      <div class="message-content">
        <div class="message-bubble"><p>${escapeHtml(text)}</p></div>
      </div>
    `;
    messagesContainer.appendChild(msgDiv);
  }

  function appendAssistantMessage(text, sources = []) {
    const msgDiv = document.createElement("div");
    msgDiv.className = "message assistant-message";

    let sourcesHtml = "";
    if (sources && sources.length > 0) {
      const sourceBadges = sources
        .map(
          (s) => `<span class="source-badge"><i class="ri-file-text-line"></i> ${escapeHtml(s.file)} (p. ${s.page})</span>`
        )
        .join("");

      sourcesHtml = `
        <div class="sources-panel">
          <span style="font-weight:600;"><i class="ri-links-line"></i> Sources:</span>
          ${sourceBadges}
        </div>
      `;
    }

    msgDiv.innerHTML = `
      <div class="avatar assistant-avatar"><i class="ri-robot-2-line"></i></div>
      <div class="message-content">
        <div class="message-bubble">${formatMarkdown(text)}</div>
        ${sourcesHtml}
      </div>
    `;

    messagesContainer.appendChild(msgDiv);
  }

  function appendTypingIndicator() {
    const msgDiv = document.createElement("div");
    msgDiv.className = "message assistant-message";
    msgDiv.innerHTML = `
      <div class="avatar assistant-avatar"><i class="ri-robot-2-line"></i></div>
      <div class="message-content">
        <div class="message-bubble">
          <div class="typing-dots">
            <span></span><span></span><span></span>
          </div>
        </div>
      </div>
    `;
    messagesContainer.appendChild(msgDiv);
    return msgDiv;
  }

  function scrollToBottom() {
    messagesContainer.scrollTop = messagesContainer.scrollHeight;
  }

  function escapeHtml(text) {
    return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }

  function formatMarkdown(text) {
    // Simple regex markdown formatting for bold, inline code, and linebreaks
    let formatted = escapeHtml(text);
    formatted = formatted.replace(/\*\*(.*?)\*\*/g, "<strong>$1</strong>");
    formatted = formatted.replace(/`(.*?)`/g, "<code>$1</code>");
    formatted = formatted.replace(/\n/g, "<br>");
    return `<p>${formatted}</p>`;
  }

  function showToast(message, type = "success") {
    const container = document.getElementById("toast-container");
    const toast = document.createElement("div");
    toast.className = `toast toast-${type}`;
    toast.innerText = message;
    container.appendChild(toast);

    setTimeout(() => {
      toast.remove();
    }, 4000);
  }
});
