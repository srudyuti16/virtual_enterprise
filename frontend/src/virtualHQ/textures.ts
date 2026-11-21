import Phaser from 'phaser';

export const TILE_WIDTH = 64;
export const TILE_HEIGHT = 32;

export function gridToIso(gridX: number, gridY: number): { x: number; y: number } {
  return {
    x: (gridX - gridY) * (TILE_WIDTH / 2),
    y: (gridX + gridY) * (TILE_HEIGHT / 2),
  };
}

export function generateHQTextures(scene: Phaser.Scene): void {
  // 1. Standard Office Floor Tile (Crisp Light Slate)
  if (!scene.textures.exists('tile_standard')) {
    const g = scene.make.graphics({ x: 0, y: 0 });
    g.fillStyle(0xf1f5f9, 1.0); // Slate-100
    g.beginPath();
    g.moveTo(32, 0);
    g.lineTo(64, 16);
    g.lineTo(32, 32);
    g.lineTo(0, 16);
    g.closePath();
    g.fillPath();

    g.lineStyle(1, 0xcbd5e1, 0.9); // Slate-300 border
    g.strokePath();

    g.generateTexture('tile_standard', 64, 32);
    g.destroy();
  }

  // 2. Executive Boardroom Floor Tile (Clean Indigo/Royal Blue)
  if (!scene.textures.exists('tile_boardroom')) {
    const g = scene.make.graphics({ x: 0, y: 0 });
    g.fillStyle(0xe0e7ff, 1.0); // Indigo-100
    g.beginPath();
    g.moveTo(32, 0);
    g.lineTo(64, 16);
    g.lineTo(32, 32);
    g.lineTo(0, 16);
    g.closePath();
    g.fillPath();

    g.lineStyle(1, 0x818cf8, 0.9); // Indigo-400 border
    g.strokePath();

    g.generateTexture('tile_boardroom', 64, 32);
    g.destroy();
  }

  // 3. Central Plaza / Reception Floor Tile (Pure White Polished Stone)
  if (!scene.textures.exists('tile_plaza')) {
    const g = scene.make.graphics({ x: 0, y: 0 });
    g.fillStyle(0xffffff, 1.0); // Pure White
    g.beginPath();
    g.moveTo(32, 0);
    g.lineTo(64, 16);
    g.lineTo(32, 32);
    g.lineTo(0, 16);
    g.closePath();
    g.fillPath();

    g.lineStyle(1, 0x06b6d4, 0.7); // Cyan-500 border
    g.strokePath();

    g.generateTexture('tile_plaza', 64, 32);
    g.destroy();
  }

  // 4. Department Floor Tile (Light Slate-50)
  if (!scene.textures.exists('tile_dept_base')) {
    const g = scene.make.graphics({ x: 0, y: 0 });
    g.fillStyle(0xf8fafc, 1.0);
    g.beginPath();
    g.moveTo(32, 0);
    g.lineTo(64, 16);
    g.lineTo(32, 32);
    g.lineTo(0, 16);
    g.closePath();
    g.fillPath();

    g.lineStyle(1, 0x94a3b8, 0.7);
    g.strokePath();

    g.generateTexture('tile_dept_base', 64, 32);
    g.destroy();
  }

  // 5. Workstation Furniture (Desk + Dual Monitors + Chair)
  if (!scene.textures.exists('furniture_workstation')) {
    const g = scene.make.graphics({ x: 0, y: 0 });
    // Isometric Desk Top (width 48, height 24)
    g.fillStyle(0x94a3b8, 1.0); // Slate-400 desk surface
    g.beginPath();
    g.moveTo(24, 8);
    g.lineTo(44, 18);
    g.lineTo(24, 28);
    g.lineTo(4, 18);
    g.closePath();
    g.fillPath();

    // Desk legs
    g.fillStyle(0x64748b, 1.0);
    g.fillRect(4, 18, 2, 8);
    g.fillRect(42, 18, 2, 8);
    g.fillRect(23, 28, 2, 8);

    // Left Monitor
    g.fillStyle(0x0284c7, 1.0); // Glowing screen
    g.fillRect(16, 6, 6, 7);
    g.lineStyle(1, 0x0f172a, 1.0);
    g.strokeRect(16, 6, 6, 7);

    // Right Monitor
    g.fillStyle(0x06b6d4, 1.0); // Glowing screen
    g.fillRect(24, 7, 7, 7);
    g.lineStyle(1, 0x0f172a, 1.0);
    g.strokeRect(24, 7, 7, 7);

    // Desk keyboard
    g.fillStyle(0x475569, 1.0);
    g.fillRect(20, 18, 8, 3);

    g.generateTexture('furniture_workstation', 48, 38);
    g.destroy();
  }

  // 6. Executive Boardroom Conference Table
  if (!scene.textures.exists('furniture_conference_table')) {
    const g = scene.make.graphics({ x: 0, y: 0 });
    // Large amber table top
    g.fillStyle(0xd97706, 1.0); // Amber-600
    g.beginPath();
    g.moveTo(60, 10);
    g.lineTo(110, 35);
    g.lineTo(60, 60);
    g.lineTo(10, 35);
    g.closePath();
    g.fillPath();

    g.lineStyle(2, 0xb45309, 0.9);
    g.strokePath();

    // Center display hologram pad
    g.fillStyle(0x6366f1, 0.6);
    g.beginPath();
    g.moveTo(60, 25);
    g.lineTo(80, 35);
    g.lineTo(60, 45);
    g.lineTo(40, 35);
    g.closePath();
    g.fillPath();

    g.generateTexture('furniture_conference_table', 120, 70);
    g.destroy();
  }
}
