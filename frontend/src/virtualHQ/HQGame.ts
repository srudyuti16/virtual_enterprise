import Phaser from 'phaser';
import { HQScene, HQSceneCallbacks } from './HQScene';
import { VirtualHQStateResponse } from '../types/virtualHq';

export interface CreateHQGameOptions {
  parent: HTMLElement;
  hqData: VirtualHQStateResponse;
  callbacks?: HQSceneCallbacks;
}

export function createHQGame(options: CreateHQGameOptions): Phaser.Game {
  const config: Phaser.Types.Core.GameConfig = {
    type: Phaser.AUTO,
    parent: options.parent,
    width: options.parent.clientWidth || 800,
    height: options.parent.clientHeight || 600,
    transparent: false,
    backgroundColor: '#090d16',
    scale: {
      mode: Phaser.Scale.RESIZE,
      autoCenter: Phaser.Scale.CENTER_BOTH,
    },
    physics: {
      default: 'arcade',
      arcade: {
        gravity: { x: 0, y: 0 },
        debug: false,
      },
    },
    scene: [HQScene],
  };

  const game = new Phaser.Game(config);

  game.events.once('ready', () => {
    const scene = game.scene.getScene('HQScene') as HQScene;
    if (scene) {
      scene.scene.start('HQScene', {
        hqData: options.hqData,
        callbacks: options.callbacks,
      });
    }
  });

  return game;
}
