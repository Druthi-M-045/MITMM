/**
 * RAG Intelligence Studio — Frontend App Logic
 * Connects to POST /chat, POST /ingest, POST /upload (file), DELETE /documents/:filename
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

  // File Upload Elements
  const triggerFileSelect = document.getElementById("trigger-file-select");
  const fileUploadInput = document.getElementById("file-upload-input");
  const fileSelectedName = document.getElementById("file-selected-name");

  let chatHistory = [];

  // API Health Check on load
  checkApiHealth();

  async function checkApiHealth() {
    try {
      const res = await fetch("/health");
      const data = await res.json();

      if (data.status === "needs_configuration") {
        const missing = [];
        if (!data.keysConfigured?.groq) missing.push("GROQ_API_KEY");
        if (!data.keysConfigured?.pinecone) missing.push("PINECONE_API_KEY");
        showWarningBanner(
          `⚠️ <strong>API Keys Required:</strong> Please open your <code>.env</code> file and replace placeholder keys: <code>${missing.join(", ")}</code>`
        );
      }
    } catch (e) {
      console.warn("Could not reach /health endpoint.", e);
    }
  }

  function showWarningBanner(htmlMessage) {
    if (document.getElementById("api-key-warning-banner")) return;
    const banner = document.createElement("div");
    banner.id = "api-key-warning-banner";
    banner.style.cssText = `
      background: rgba(239,68,68,0.2);
      border: 1px solid rgba(239,68,68,0.5);
      color: #fca5a5;
      padding: 12px 20px;
      font-size: 13px;
      line-height: 1.5;
      display: flex;
      align-items: center;
      justify-content: space-between;
      backdrop-filter: blur(10px);
    `;
    banner.innerHTML = `
      <div>${htmlMessage}</div>
      <button onclick="this.parentElement.remove()" style="background:none;border:none;color:#fca5a5;cursor:pointer;font-size:16px;">✕</button>
    `;
    const chatWorkspace = document.querySelector(".chat-workspace");
    const chatHeader = document.querySelector(".chat-header");
    chatWorkspace.insertBefore(banner, chatHeader.nextSibling);
  }

  // Auto-resize textarea
  userInput.addEventListener("input", () => {
    userInput.style.height = "auto";
    userInput.style.height = `${Math.min(userInput.scrollHeight, 120)}px`;
  });

  userInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      chatForm.dispatchEvent(new Event("submit"));
    }
  });

  // ── Chat Submission ──────────────────────────────────────────────────────
  chatForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const question = userInput.value.trim();
    if (!question) return;

    userInput.value = "";
    userInput.style.height = "auto";
    appendUserMessage(question);

    const typingElement = appendTypingIndicator();
    scrollToBottom();

    try {
      const response = await fetch("/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question, chatHistory: chatHistory.slice(-6) }),
      });

      const data = await response.json();
      typingElement.remove();

      if (!response.ok) throw new Error(data.message || data.error || "Failed to get response.");

      appendAssistantMessage(data.answer, data.sources);
      chatHistory.push({ role: "user", content: question });
      chatHistory.push({ role: "assistant", content: data.answer });
    } catch (error) {
      typingElement.remove();
      appendAssistantMessage(`⚠️ **Error**: ${error.message}`, []);
      showToast(error.message, "error");
    }

    scrollToBottom();
  });

  // ── File Upload Trigger ──────────────────────────────────────────────────
  triggerFileSelect.addEventListener("click", () => {
    fileUploadInput.click();
  });

  fileUploadInput.addEventListener("change", async () => {
    const file = fileUploadInput.files[0];
    if (!file) return;

    // Show selected filename badge
    fileSelectedName.textContent = `📄 ${file.name}`;
    fileSelectedName.style.display = "block";

    // Disable button and show loading state
    triggerFileSelect.disabled = true;
    triggerFileSelect.innerHTML = `<i class="ri-loader-4-line ri-spin"></i> Uploading & Ingesting...`;

    try {
      const formData = new FormData();
      formData.append("file", file);

      showToast(`Uploading "${file.name}"... This may take a moment.`, "success");

      const response = await fetch("/upload", {
        method: "POST",
        body: formData,
      });

      const data = await response.json();

      if (!response.ok) throw new Error(data.message || data.error || "Upload failed.");

      showToast(`✅ "${file.name}" ingested: ${data.chunksIngested} chunks into Pinecone!`, "success");

      // Reset file input
      fileUploadInput.value = "";
      fileSelectedName.textContent = "";
      fileSelectedName.style.display = "none";
    } catch (error) {
      showToast(`Upload Error: ${error.message}`, "error");
      fileSelectedName.style.display = "none";
    } finally {
      triggerFileSelect.disabled = false;
      triggerFileSelect.innerHTML = `<i class="ri-upload-2-line"></i> Select & Ingest File`;
    }
  });

  // ── Directory Ingestion ──────────────────────────────────────────────────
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
      if (!response.ok) throw new Error(data.message || data.error || "Ingestion failed.");
      showToast(`Ingested ${data.chunksIngested} chunk(s) from ${data.filesProcessed} file(s).`, "success");
    } catch (error) {
      showToast(`Ingestion Error: ${error.message}`, "error");
    } finally {
      ingestBtn.disabled = false;
      ingestBtn.innerHTML = `<i class="ri-folder-upload-line"></i> Ingest`;
    }
  });

  // ── Delete Document ──────────────────────────────────────────────────────
  deleteBtn.addEventListener("click", async () => {
    const filename = deleteFilenameInput.value.trim();
    if (!filename) { showToast("Please enter a filename to delete.", "error"); return; }

    deleteBtn.disabled = true;
    deleteBtn.innerHTML = `<i class="ri-loader-4-line ri-spin"></i>`;

    try {
      const response = await fetch(`/documents/${encodeURIComponent(filename)}`, { method: "DELETE" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || data.error || "Deletion failed.");
      showToast(data.message || `Deleted ${filename} from Pinecone.`, "success");
      deleteFilenameInput.value = "";
    } catch (error) {
      showToast(`Delete Error: ${error.message}`, "error");
    } finally {
      deleteBtn.disabled = false;
      deleteBtn.innerHTML = `<i class="ri-delete-bin-6-line"></i> Delete`;
    }
  });

  // ── Clear Chat ───────────────────────────────────────────────────────────
  clearChatBtn.addEventListener("click", () => {
    chatHistory = [];
    messagesContainer.innerHTML = `
      <div class="message assistant-message">
        <div class="avatar assistant-avatar"><i class="ri-robot-2-line"></i></div>
        <div class="message-content">
          <div class="message-bubble"><p>Conversation cleared. Ready for your next question!</p></div>
        </div>
      </div>`;
    showToast("Chat history cleared.", "success");
  });

  // ── Quick Prompt Chips ───────────────────────────────────────────────────
  promptChips.forEach((chip) => {
    chip.addEventListener("click", () => {
      userInput.value = chip.dataset.prompt;
      chatForm.dispatchEvent(new Event("submit"));
    });
  });

  // ── Helper Functions ─────────────────────────────────────────────────────
  function appendUserMessage(text) {
    const msgDiv = document.createElement("div");
    msgDiv.className = "message user-message";
    msgDiv.innerHTML = `
      <div class="avatar user-avatar"><i class="ri-user-3-line"></i></div>
      <div class="message-content">
        <div class="message-bubble"><p>${escapeHtml(text)}</p></div>
      </div>`;
    messagesContainer.appendChild(msgDiv);
  }

  function appendAssistantMessage(text, sources = []) {
    const msgDiv = document.createElement("div");
    msgDiv.className = "message assistant-message";

    let sourcesHtml = "";
    if (sources && sources.length > 0) {
      const badges = sources.map(
        (s) => `<span class="source-badge"><i class="ri-file-text-line"></i> ${escapeHtml(s.file)} (p.${s.page})</span>`
      ).join("");
      sourcesHtml = `<div class="sources-panel"><span style="font-weight:600;"><i class="ri-links-line"></i> Sources:</span>${badges}</div>`;
    }

    msgDiv.innerHTML = `
      <div class="avatar assistant-avatar"><i class="ri-robot-2-line"></i></div>
      <div class="message-content">
        <div class="message-bubble">${formatMarkdown(text)}</div>
        ${sourcesHtml}
      </div>`;
    messagesContainer.appendChild(msgDiv);
  }

  function appendTypingIndicator() {
    const msgDiv = document.createElement("div");
    msgDiv.className = "message assistant-message";
    msgDiv.innerHTML = `
      <div class="avatar assistant-avatar"><i class="ri-robot-2-line"></i></div>
      <div class="message-content">
        <div class="message-bubble">
          <div class="typing-dots"><span></span><span></span><span></span></div>
        </div>
      </div>`;
    messagesContainer.appendChild(msgDiv);
    return msgDiv;
  }

  function scrollToBottom() { messagesContainer.scrollTop = messagesContainer.scrollHeight; }

  function escapeHtml(text) {
    return String(text).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;");
  }

  function formatMarkdown(text) {
    let f = escapeHtml(text);
    f = f.replace(/\*\*(.*?)\*\*/g, "<strong>$1</strong>");
    f = f.replace(/`(.*?)`/g, "<code>$1</code>");
    f = f.replace(/\n/g, "<br>");
    return `<p>${f}</p>`;
  }

  function showToast(message, type = "success") {
    const container = document.getElementById("toast-container");
    const toast = document.createElement("div");
    toast.className = `toast toast-${type}`;
    toast.innerText = message;
    container.appendChild(toast);
    setTimeout(() => toast.remove(), 4500);
  }
});
