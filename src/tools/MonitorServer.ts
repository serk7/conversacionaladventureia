import * as http from 'http';
import { WebSocketServer, WebSocket } from 'ws';
import * as fs from 'fs';
import * as path from 'path';

export interface MonitorData {
  screenshot: string; // base64 encoded PNG
  logs: string[];
  timestamp: number;
}

export class MonitorServer {
  private server: http.Server;
  private wss: WebSocketServer;
  private port: number;
  private clients: Set<WebSocket> = new Set();
  private latestScreenshot: Buffer | null = null;
  private logs: string[] = [];

  constructor(port: number = 3000) {
    this.port = port;
    this.server = http.createServer(this.handleHttpRequest.bind(this));
    this.wss = new WebSocketServer({ server: this.server });
    this.setupWebSocket();
  }

  private handleHttpRequest(req: http.IncomingMessage, res: http.ServerResponse): void {
    if (req.url === '/' || req.url === '/index.html') {
      const htmlPath = path.join(__dirname, 'monitor.html');
      fs.readFile(htmlPath, 'utf8', (err, data) => {
        if (err) {
          res.writeHead(500, { 'Content-Type': 'text/plain' });
          res.end('Error loading page');
          console.error('Error reading monitor.html:', err);
          return;
        }
        res.writeHead(200, { 'Content-Type': 'text/html' });
        res.end(data);
      });
    } else {
      res.writeHead(404);
      res.end('Not Found');
    }
  }

  private setupWebSocket(): void {
    this.wss.on('connection', (ws: WebSocket) => {
      console.log('New WebSocket client connected');
      this.clients.add(ws);

      // Send initial data to the new client
      if (this.latestScreenshot || this.logs.length > 0) {
        this.sendToClient(ws, {
          screenshot: this.latestScreenshot ? this.latestScreenshot.toString('base64') : '',
          logs: this.logs,
          timestamp: Date.now(),
        });
      }

      ws.on('close', () => {
        console.log('WebSocket client disconnected');
        this.clients.delete(ws);
      });

      ws.on('error', (error) => {
        console.error('WebSocket error:', error);
        this.clients.delete(ws);
      });
    });
  }

  private sendToClient(ws: WebSocket, data: MonitorData): void {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(data));
    }
  }

  private broadcast(data: MonitorData): void {
    const payload = JSON.stringify(data);
    this.clients.forEach((client) => {
      if (client.readyState === WebSocket.OPEN) {
        client.send(payload);
      }
    });
  }

  public updateScreenshot(screenshot: Buffer): void {
    this.latestScreenshot = screenshot;
    this.broadcast({
      screenshot: screenshot.toString('base64'),
      logs: this.logs,
      timestamp: Date.now(),
    });
  }

  public addLog(logEntry: string): void {
    this.logs.push(logEntry);
    // Keep only last 1000 log entries
    if (this.logs.length > 1000) {
      this.logs = this.logs.slice(-1000);
    }
    this.broadcast({
      screenshot: this.latestScreenshot ? this.latestScreenshot.toString('base64') : '',
      logs: this.logs,
      timestamp: Date.now(),
    });
  }

  public clearLogs(): void {
    this.logs = [];
    this.broadcast({
      screenshot: this.latestScreenshot ? this.latestScreenshot.toString('base64') : '',
      logs: this.logs,
      timestamp: Date.now(),
    });
  }

  public start(): Promise<void> {
    return new Promise((resolve) => {
      this.server.listen(this.port, () => {
        console.log(`Monitor server running at http://localhost:${this.port}`);
        console.log(`WebSocket server ready for connections`);
        resolve();
      });
    });
  }

  public stop(): Promise<void> {
    return new Promise((resolve, reject) => {
      this.wss.close((err) => {
        if (err) {
          reject(err);
          return;
        }
        this.server.close((err) => {
          if (err) {
            reject(err);
            return;
          }
          resolve();
        });
      });
    });
  }
}
