export class ProjectSocket {
  constructor(projectId, handlers) {
    this.projectId = projectId;
    this.handlers = handlers;
    this.ws = null;
    this.closedByUser = false;
    this.reconnectTimer = null;
  }

  connect() {
    const token = localStorage.getItem("token");
    if (!token || !this.projectId) return;

    this.handlers?.onStatusChange?.("reconnecting");
    const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
    const url = `${protocol}//${window.location.host}/ws/projects/${this.projectId}?token=${encodeURIComponent(token)}`;
    this.ws = new WebSocket(url);

    this.ws.onopen = () => {
      this.handlers?.onStatusChange?.("connected");
    };

    this.ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data);
        this.handlers?.onEvent?.(msg);
      } catch (err) {
        console.error("Invalid WebSocket message:", err);
      }
    };

    this.ws.onerror = () => {
      this.handlers?.onStatusChange?.("disconnected");
    };

    this.ws.onclose = () => {
      if (!this.closedByUser) {
        this.handlers?.onStatusChange?.("reconnecting");
        this.reconnectTimer = setTimeout(() => this.connect(), 2500);
      } else {
        this.handlers?.onStatusChange?.("disconnected");
      }
    };
  }

  send(payload) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(payload));
    }
  }

  emitTyping() {
    this.send({ event: "user:typing" });
  }

  disconnect() {
    this.closedByUser = true;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
  }
}
