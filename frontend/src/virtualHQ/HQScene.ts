import Phaser from 'phaser';
import { HQAgentLocation, HQRoom, HQWorkstation, VirtualHQStateResponse } from '../types/virtualHq';
import { generateHQTextures, gridToIso } from './textures';

export interface HQSceneCallbacks {
  onAgentSelected?: (agent: HQAgentLocation | null) => void;
  onRoomSelected?: (room: HQRoom | null) => void;
  onHoverAgent?: (agent: HQAgentLocation | null) => void;
  onReady?: () => void;
}

export class HQScene extends Phaser.Scene {
  private hqData: VirtualHQStateResponse | null = null;
  private callbacks: HQSceneCallbacks = {};

  // Display Containers & GameObjects
  private roomLayer!: Phaser.GameObjects.Container;
  private furnitureLayer!: Phaser.GameObjects.Container;
  private agentLayer!: Phaser.GameObjects.Container;

  private agentContainers: Map<string, Phaser.GameObjects.Container> = new Map();
  private roomContainers: Map<string, Phaser.GameObjects.Container> = new Map();

  // Interaction State
  private isDragging = false;
  private dragStartX = 0;
  private dragStartY = 0;
  private cameraStartX = 0;
  private cameraStartY = 0;

  constructor() {
    super({ key: 'HQScene' });
  }

  public init(data: { hqData: VirtualHQStateResponse; callbacks: HQSceneCallbacks }): void {
    this.hqData = data.hqData;
    this.callbacks = data.callbacks || {};
  }

  public updateHQData(newData: VirtualHQStateResponse): void {
    this.hqData = newData;
    this.rebuildScene();
  }

  public create(): void {
    // 1. Generate procedural isometric textures
    generateHQTextures(this);

    // 2. Setup scene layers
    this.roomLayer = this.add.container(0, 0);
    this.furnitureLayer = this.add.container(0, 0);
    this.agentLayer = this.add.container(0, 0);

    // 3. Setup Camera Controls (Pan & Zoom)
    this.setupCameraControls();

    // 4. Render Layout
    if (this.hqData) {
      this.rebuildScene();
    }

    if (this.callbacks.onReady) {
      this.callbacks.onReady();
    }
  }

  private setupCameraControls(): void {
    const cam = this.cameras.main;
    cam.setBackgroundColor('#f8fafc'); // Crisp light theme background
    cam.setZoom(1.0);

    // Drag to pan
    this.input.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      // Ignore clicks on UI or when right-clicking
      if (pointer.button === 0) {
        this.isDragging = true;
        this.dragStartX = pointer.x;
        this.dragStartY = pointer.y;
        this.cameraStartX = cam.scrollX;
        this.cameraStartY = cam.scrollY;
      }
    });

    this.input.on('pointermove', (pointer: Phaser.Input.Pointer) => {
      if (this.isDragging) {
        const dx = (pointer.x - this.dragStartX) / cam.zoom;
        const dy = (pointer.y - this.dragStartY) / cam.zoom;
        cam.scrollX = this.cameraStartX - dx;
        cam.scrollY = this.cameraStartY - dy;
      }
    });

    this.input.on('pointerup', () => {
      this.isDragging = false;
    });

    // Mouse wheel zoom
    this.input.on('wheel', (_pointer: any, _gameObjects: any, _deltaX: number, deltaY: number) => {
      const currentZoom = cam.zoom;
      const zoomFactor = deltaY > 0 ? 0.9 : 1.1;
      const targetZoom = Phaser.Math.Clamp(currentZoom * zoomFactor, 0.4, 2.5);
      cam.zoomTo(targetZoom, 150, 'Power2');
    });
  }

  public rebuildScene(): void {
    if (!this.hqData) return;

    this.roomLayer.removeAll(true);
    this.furnitureLayer.removeAll(true);
    this.agentLayer.removeAll(true);
    this.agentContainers.clear();
    this.roomContainers.clear();

    // Render Rooms
    this.renderRooms(this.hqData.rooms);

    // Render Workstations & Conference Tables
    this.renderWorkstations(this.hqData.workstations);
    this.renderConferenceTable();

    // Render Agents
    this.renderAgents(this.hqData.agents);

    // Center camera on Plaza initially
    this.focusRoom('room_central_plaza', false);
  }

  private renderRooms(rooms: HQRoom[]): void {
    rooms.forEach((room) => {
      const roomContainer = this.add.container(0, 0);

      // Draw floor tiles inside room bounds
      for (let rx = 0; rx < room.width; rx++) {
        for (let ry = 0; ry < room.height; ry++) {
          const gx = room.grid_x + rx;
          const gy = room.grid_y + ry;
          const iso = gridToIso(gx, gy);

          let textureKey = 'tile_standard';
          if (room.room_type === 'BOARDROOM') {
            textureKey = 'tile_boardroom';
          } else if (room.room_type === 'RECEPTION') {
            textureKey = 'tile_plaza';
          }

          const tile = this.add.image(iso.x, iso.y, textureKey);
          tile.setOrigin(0.5, 0.5);
          tile.setDepth(iso.y);
          roomContainer.add(tile);
        }
      }

      // Room Header Pill Label
      const centerGx = room.grid_x + room.width / 2;
      const centerGy = room.grid_y;
      const centerIso = gridToIso(centerGx, centerGy);

      const labelY = centerIso.y - 20;

      const tagBg = this.add.graphics();
      tagBg.fillStyle(Phaser.Display.Color.HexStringToColor(room.color_hex).color, 0.85);
      tagBg.fillRoundedRect(centerIso.x - 70, labelY - 12, 140, 24, 6);
      tagBg.lineStyle(1, 0xffffff, 0.4);
      tagBg.strokeRoundedRect(centerIso.x - 70, labelY - 12, 140, 24, 6);
      tagBg.setDepth(centerIso.y + 100);

      const labelText = this.add.text(centerIso.x, labelY, room.name, {
        fontSize: '11px',
        color: '#ffffff',
        fontStyle: 'bold',
        fontFamily: 'Inter, system-ui, sans-serif',
      });
      labelText.setOrigin(0.5, 0.5);
      labelText.setDepth(centerIso.y + 101);

      // Make room label interactive
      labelText.setInteractive({ useHandCursor: true });
      labelText.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
        pointer.event.stopPropagation();
        if (this.callbacks.onRoomSelected) {
          this.callbacks.onRoomSelected(room);
        }
        this.focusRoom(room.id, true);
      });

      roomContainer.add(tagBg);
      roomContainer.add(labelText);

      this.roomLayer.add(roomContainer);
      this.roomContainers.set(room.id, roomContainer);
    });
  }

  private renderWorkstations(workstations: HQWorkstation[]): void {
    workstations.forEach((ws) => {
      const iso = gridToIso(ws.grid_x, ws.grid_y);
      const desk = this.add.image(iso.x, iso.y - 10, 'furniture_workstation');
      desk.setOrigin(0.5, 0.5);
      desk.setDepth(iso.y + 5);

      // Desk Name Tag
      if (ws.assigned_agent_name) {
        const tag = this.add.text(iso.x, iso.y + 12, ws.assigned_agent_name.split(' ')[0], {
          fontSize: '9px',
          color: '#94a3b8',
          fontFamily: 'monospace',
        });
        tag.setOrigin(0.5, 0.5);
        tag.setDepth(iso.y + 6);
        this.furnitureLayer.add(tag);
      }

      this.furnitureLayer.add(desk);
    });
  }

  private renderConferenceTable(): void {
    // Executive Boardroom center: grid_x: 15, grid_y: 5
    const iso = gridToIso(15, 5);
    const table = this.add.image(iso.x, iso.y, 'furniture_conference_table');
    table.setOrigin(0.5, 0.5);
    table.setDepth(iso.y + 10);
    this.furnitureLayer.add(table);
  }

  private renderAgents(agents: HQAgentLocation[]): void {
    agents.forEach((agent) => {
      const iso = gridToIso(agent.grid_x, agent.grid_y);
      const container = this.add.container(iso.x, iso.y - 12);
      container.setDepth(iso.y + 20);

      // 1. Shadow beneath agent
      const shadow = this.add.ellipse(0, 14, 22, 10, 0x000000, 0.5);

      // 2. Status Halo Ring (color based on agent live status)
      const haloColor = this.getStatusColor(agent.status);
      const halo = this.add.circle(0, 0, 17, haloColor, 0.25);
      const haloBorder = this.add.circle(0, 0, 16);
      haloBorder.setStrokeStyle(2, haloColor, 0.9);

      // Pulse animation for active or reasoning agents
      if (agent.status === 'REASONING' || agent.status === 'ACTIVE') {
        this.tweens.add({
          targets: [halo, haloBorder],
          scale: 1.25,
          alpha: 0.1,
          duration: 1000,
          yoyo: true,
          repeat: -1,
          ease: 'Sine.easeInOut',
        });
      }

      // 3. Isometric Character Token Body
      const bodyBg = this.add.circle(0, 0, 13, 0x1e293b, 1.0);
      const deptColor = agent.department_name ? 0x3b82f6 : 0x64748b;
      bodyBg.setStrokeStyle(2, deptColor, 1.0);

      // 4. Callsign / Initial badge
      const initials = agent.callsign.substring(0, 3).toUpperCase();
      const initialText = this.add.text(0, -1, initials, {
        fontSize: '9px',
        color: '#ffffff',
        fontStyle: 'bold',
        fontFamily: 'Inter, system-ui, sans-serif',
      });
      initialText.setOrigin(0.5, 0.5);

      // 5. Callsign floating text label
      const nameLabelBg = this.add.graphics();
      nameLabelBg.fillStyle(0x0f172a, 0.85);
      nameLabelBg.fillRoundedRect(-30, -28, 60, 14, 4);
      nameLabelBg.lineStyle(1, haloColor, 0.7);
      nameLabelBg.strokeRoundedRect(-30, -28, 60, 14, 4);

      const nameLabel = this.add.text(0, -21, agent.callsign, {
        fontSize: '8px',
        color: '#f8fafc',
        fontStyle: 'bold',
        fontFamily: 'Inter, system-ui, sans-serif',
      });
      nameLabel.setOrigin(0.5, 0.5);

      container.add([shadow, halo, haloBorder, bodyBg, initialText, nameLabelBg, nameLabel]);

      // Interactive Click & Hover
      bodyBg.setInteractive({ useHandCursor: true });
      bodyBg.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
        pointer.event.stopPropagation();
        if (this.callbacks.onAgentSelected) {
          this.callbacks.onAgentSelected(agent);
        }
      });

      bodyBg.on('pointerover', () => {
        this.tweens.add({
          targets: container,
          scale: 1.2,
          duration: 120,
          ease: 'Power1',
        });
        if (this.callbacks.onHoverAgent) {
          this.callbacks.onHoverAgent(agent);
        }
      });

      bodyBg.on('pointerout', () => {
        this.tweens.add({
          targets: container,
          scale: 1.0,
          duration: 120,
          ease: 'Power1',
        });
        if (this.callbacks.onHoverAgent) {
          this.callbacks.onHoverAgent(null);
        }
      });

      this.agentLayer.add(container);
      this.agentContainers.set(agent.agent_id, container);
    });
  }

  public animateAgentMovement(
    agentId: string,
    targetGridX: number,
    targetGridY: number,
    onComplete?: () => void
  ): void {
    const container = this.agentContainers.get(agentId);
    if (!container) return;

    const targetIso = gridToIso(targetGridX, targetGridY);
    const targetY = targetIso.y - 12;

    // Walking bounce tween
    const bounceTween = this.tweens.add({
      targets: container,
      y: '-=4',
      duration: 180,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });

    // Horizontal & vertical travel tween
    this.tweens.add({
      targets: container,
      x: targetIso.x,
      y: targetY,
      duration: 1600,
      ease: 'Power2.easeInOut',
      onUpdate: () => {
        container.setDepth(container.y + 32);
      },
      onComplete: () => {
        bounceTween.stop();
        container.y = targetY;
        container.setDepth(targetIso.y + 20);
        if (onComplete) onComplete();
      },
    });
  }

  public focusRoom(roomId: string, smooth: boolean = true): void {
    if (!this.hqData) return;
    const room = this.hqData.rooms.find((r) => r.id === roomId);
    if (!room) return;

    const centerGx = room.grid_x + room.width / 2;
    const centerGy = room.grid_y + room.height / 2;
    const iso = gridToIso(centerGx, centerGy);

    const cam = this.cameras.main;
    if (smooth) {
      cam.pan(iso.x, iso.y, 600, 'Power2');
    } else {
      cam.centerOn(iso.x, iso.y);
    }
  }

  public focusAgent(agentId: string): void {
    const container = this.agentContainers.get(agentId);
    if (!container) return;
    this.cameras.main.pan(container.x, container.y, 600, 'Power2');
  }

  public zoomIn(): void {
    const cam = this.cameras.main;
    const target = Phaser.Math.Clamp(cam.zoom * 1.25, 0.4, 2.5);
    cam.zoomTo(target, 200, 'Power2');
  }

  public zoomOut(): void {
    const cam = this.cameras.main;
    const target = Phaser.Math.Clamp(cam.zoom * 0.8, 0.4, 2.5);
    cam.zoomTo(target, 200, 'Power2');
  }

  public resetView(): void {
    const cam = this.cameras.main;
    cam.zoomTo(1.0, 300, 'Power2');
    this.focusRoom('room_central_plaza', true);
  }

  private getStatusColor(status: string): number {
    switch (status.toUpperCase()) {
      case 'IDLE':
        return 0x22c55e; // Green
      case 'ACTIVE':
        return 0x06b6d4; // Cyan/Electric Blue
      case 'REASONING':
        return 0x8b5cf6; // Purple/Indigo
      case 'AWAITING_APPROVAL':
        return 0xf59e0b; // Amber
      case 'PAUSED':
        return 0xf97316; // Orange
      case 'TERMINATED':
        return 0xef4444; // Red
      default:
        return 0x64748b; // Slate
    }
  }
}
