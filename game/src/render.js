// The renderer: paints the vale, the forager, the wolves and the HUD onto one canvas,
// then the day-night darkness and the light of fires and torches over it.
import { ATTACK_COOLDOWN, CAMPFIRE_REPEL, PLAYER_RADIUS, WORLD_HEIGHT, WORLD_WIDTH } from './config.js';
import { cycleInfo } from './daynight.js';
import { costText, ITEM_NAMES, RECIPES } from './crafting.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';
export const SCREEN_WIN = 'win';

const INVENTORY_ORDER = ['wood', 'stone', 'fibre', 'berry', 'meat', 'pelt'];
const SLOT = 46;
const SLOT_GAP = 8;

/** Where the HUD's clickable craft buttons sit, so the game can hit-test a click. */
export function hudLayout(width, height) {
  const buttonWidth = 168;
  const buttonHeight = 54;
  const gap = 8;
  const totalWidth = RECIPES.length * buttonWidth + (RECIPES.length - 1) * gap;
  const x0 = width - totalWidth - 16;
  const y0 = height - buttonHeight - 14;
  return {
    craftButtons: RECIPES.map((recipe, index) => ({
      x: x0 + index * (buttonWidth + gap),
      y: y0,
      w: buttonWidth,
      h: buttonHeight,
      recipe,
    })),
  };
}

function mulberry(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  // Soft ground patches, fixed for the life of the renderer.
  const groundRandom = mulberry(20261130);
  const patches = [];
  for (let index = 0; index < 90; index += 1) {
    patches.push({
      x: groundRandom() * WORLD_WIDTH,
      y: groundRandom() * WORLD_HEIGHT,
      rx: 90 + groundRandom() * 190,
      ry: 60 + groundRandom() * 120,
      shade: groundRandom(),
    });
  }

  function resize() {
    const width = canvas.clientWidth || 1280;
    const height = canvas.clientHeight || 800;
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    return { width, height };
  }

  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
  }

  function bar(x, y, w, h, fraction, fill, label) {
    roundRect(x, y, w, h, 7);
    ctx.fillStyle = 'rgba(8, 12, 8, 0.62)';
    ctx.fill();
    if (fraction > 0) {
      roundRect(x + 2, y + 2, Math.max(4, (w - 4) * fraction), h - 4, 5);
      ctx.fillStyle = fill;
      ctx.fill();
    }
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, x + 8, y + h / 2 + 0.5);
  }

  function drawGround(camera) {
    ctx.fillStyle = '#5d8a48';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    for (const patch of patches) {
      const x = patch.x - camera.x;
      const y = patch.y - camera.y;
      if (x < -patch.rx || x > canvas.width + patch.rx || y < -patch.ry || y > canvas.height + patch.ry) continue;
      ctx.fillStyle = patch.shade < 0.5 ? 'rgba(74, 110, 56, 0.5)' : 'rgba(110, 150, 74, 0.45)';
      ctx.beginPath();
      ctx.ellipse(x, y, patch.rx, patch.ry, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawPond(state, camera) {
    const pond = state.pond;
    const x = pond.x - camera.x;
    const y = pond.y - camera.y;
    ctx.fillStyle = '#3f7fa8';
    ctx.beginPath();
    ctx.ellipse(x, y, pond.rx, pond.ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#5aa0c4';
    ctx.beginPath();
    ctx.ellipse(x, y - 6, pond.rx * 0.78, pond.ry * 0.72, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
    ctx.lineWidth = 2;
    for (let index = 0; index < 3; index += 1) {
      const ripple = ((state.time * 0.35 + index / 3) % 1);
      ctx.beginPath();
      ctx.ellipse(x, y, pond.rx * 0.25 * ripple + 12, pond.ry * 0.25 * ripple + 8, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  function drawDecor(state, camera) {
    for (const item of state.decor) {
      const x = item.x - camera.x;
      const y = item.y - camera.y;
      if (x < -20 || x > canvas.width + 20 || y < -20 || y > canvas.height + 20) continue;
      if (item.kind === 'tuft') {
        ctx.strokeStyle = '#4c7a38';
        ctx.lineWidth = 2;
        for (let blade = -1; blade <= 1; blade += 1) {
          ctx.beginPath();
          ctx.moveTo(x + blade * 4, y);
          ctx.lineTo(x + blade * 5 + Math.sin(item.seed) * 3, y - 9 - Math.abs(blade) * -2);
          ctx.stroke();
        }
      } else if (item.kind === 'flower') {
        ctx.fillStyle = item.seed > 3 ? '#e8e6f0' : '#f2d06b';
        ctx.beginPath();
        ctx.arc(x, y, 3, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#3f6b2f';
        ctx.fillRect(x - 1, y, 2, 6);
      } else {
        ctx.fillStyle = '#8b8f7a';
        ctx.beginPath();
        ctx.ellipse(x, y, 4, 3, item.seed, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  function drawResource(resource, camera) {
    const x = resource.x - camera.x;
    const y = resource.y - camera.y;
    if (x < -70 || x > canvas.width + 70 || y < -70 || y > canvas.height + 70) return;
    const damage = resource.hp / resource.maxHp;
    if (resource.kind === 'tree') {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.18)';
      ctx.beginPath();
      ctx.ellipse(x, y + 16, 26, 9, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#6b4a2b';
      ctx.fillRect(x - 5, y - 6, 10, 24);
      const sway = Math.sin(resource.seed + resource.hp) * 2;
      ctx.fillStyle = damage > 0.66 ? '#2f6b2a' : damage > 0.33 ? '#3d7a33' : '#4c8a3c';
      ctx.beginPath();
      ctx.arc(x + sway - 12, y - 14, 17, 0, Math.PI * 2);
      ctx.arc(x + sway + 12, y - 14, 17, 0, Math.PI * 2);
      ctx.arc(x + sway, y - 30, 20, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#5da244';
      ctx.beginPath();
      ctx.arc(x + sway - 6, y - 34, 10, 0, Math.PI * 2);
      ctx.fill();
    } else if (resource.kind === 'rock') {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.18)';
      ctx.beginPath();
      ctx.ellipse(x, y + 12, 24, 8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#8a8f96';
      ctx.beginPath();
      ctx.moveTo(x - 22, y + 10);
      ctx.lineTo(x - 14, y - 16);
      ctx.lineTo(x + 4, y - 22);
      ctx.lineTo(x + 22, y - 4);
      ctx.lineTo(x + 18, y + 12);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#a9adb3';
      ctx.beginPath();
      ctx.moveTo(x - 14, y - 16);
      ctx.lineTo(x + 4, y - 22);
      ctx.lineTo(x + 12, y - 6);
      ctx.lineTo(x - 6, y - 2);
      ctx.closePath();
      ctx.fill();
    } else if (resource.kind === 'bush') {
      ctx.fillStyle = '#2c5a24';
      ctx.beginPath();
      ctx.arc(x - 10, y - 4, 13, 0, Math.PI * 2);
      ctx.arc(x + 10, y - 4, 13, 0, Math.PI * 2);
      ctx.arc(x, y - 14, 15, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#e05656';
      const berries = Math.max(1, Math.round(5 * damage));
      for (let index = 0; index < berries; index += 1) {
        const angle = resource.seed + (index * Math.PI * 2) / 5;
        ctx.beginPath();
        ctx.arc(x + Math.cos(angle) * 11, y - 8 + Math.sin(angle) * 8, 3, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      // Grass tuft to cut for fibre.
      ctx.strokeStyle = '#c9b458';
      ctx.lineWidth = 3;
      for (let blade = -2; blade <= 2; blade += 1) {
        ctx.beginPath();
        ctx.moveTo(x + blade * 4, y + 6);
        ctx.lineTo(x + blade * 6, y - 12 - Math.abs(blade) * -3);
        ctx.stroke();
      }
    }
    // A thin health ring while a spot is being worked.
    if (resource.hp < resource.maxHp) {
      ctx.strokeStyle = 'rgba(255, 248, 224, 0.85)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(x, y, resource.radius + 8, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * damage);
      ctx.stroke();
    }
  }

  function drawCampfire(structure, camera) {
    const x = structure.x - camera.x;
    const y = structure.y - camera.y;
    if (x < -120 || x > canvas.width + 120 || y < -120 || y > canvas.height + 120) return;
    ctx.fillStyle = '#7d838c';
    for (let index = 0; index < 7; index += 1) {
      const angle = (index / 7) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(x + Math.cos(angle) * 20, y + Math.sin(angle) * 14, 5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = '#6b4a2b';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(x - 12, y + 6);
    ctx.lineTo(x + 12, y - 4);
    ctx.moveTo(x + 12, y + 6);
    ctx.lineTo(x - 12, y - 4);
    ctx.stroke();
    if (structure.lit) {
      const flicker = Math.sin(structure.flicker * 9) * 2 + Math.sin(structure.flicker * 23) * 1.2;
      ctx.fillStyle = '#ff8c2e';
      ctx.beginPath();
      ctx.moveTo(x - 9, y + 4);
      ctx.quadraticCurveTo(x - 12, y - 14 - flicker, x, y - 22 - flicker);
      ctx.quadraticCurveTo(x + 12, y - 14 - flicker, x + 9, y + 4);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ffd23e';
      ctx.beginPath();
      ctx.moveTo(x - 5, y + 4);
      ctx.quadraticCurveTo(x - 6, y - 8 - flicker, x, y - 13 - flicker);
      ctx.quadraticCurveTo(x + 6, y - 8 - flicker, x + 5, y + 4);
      ctx.closePath();
      ctx.fill();
    }
  }

  function drawWolf(wolf, camera) {
    const x = wolf.x - camera.x;
    const y = wolf.y - camera.y;
    if (x < -70 || x > canvas.width + 70 || y < -70 || y > canvas.height + 70) return;
    const bob = Math.sin(wolf.phase) * 2;
    ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
    ctx.beginPath();
    ctx.ellipse(x, y + 12, 26, 8, 0, 0, Math.PI * 2);
    ctx.fill();
    // Tail, body, head: a dark shape with ember eyes, readable at a glance.
    ctx.strokeStyle = '#2e323d';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(x - 22, y - 2 + bob);
    ctx.quadraticCurveTo(x - 36, y - 10 + bob, x - 30, y - 18 + bob);
    ctx.stroke();
    ctx.fillStyle = '#3a3f4a';
    ctx.beginPath();
    ctx.ellipse(x, y + bob, 26, 13, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(x + 22, y - 8 + bob, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(x + 16, y - 16 + bob);
    ctx.lineTo(x + 18, y - 26 + bob);
    ctx.lineTo(x + 24, y - 17 + bob);
    ctx.moveTo(x + 26, y - 17 + bob);
    ctx.lineTo(x + 30, y - 26 + bob);
    ctx.lineTo(x + 33, y - 16 + bob);
    ctx.fill();
    // Ember eyes and a faint ember glow along the back.
    ctx.fillStyle = '#ff7a2e';
    ctx.beginPath();
    ctx.arc(x + 25, y - 10 + bob, 2.6, 0, Math.PI * 2);
    ctx.arc(x + 29, y - 10 + bob, 2.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 122, 46, 0.5)';
    ctx.beginPath();
    ctx.ellipse(x - 4, y - 11 + bob, 14, 3, 0, 0, Math.PI * 2);
    ctx.fill();
    // Wounds show as the wolf is hurt.
    if (wolf.hp < 3) {
      ctx.strokeStyle = 'rgba(255, 90, 60, 0.9)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x - 8, y - 12 + bob);
      ctx.lineTo(x + 2, y - 4 + bob);
      ctx.stroke();
    }
  }

  function drawPlayer(state, camera) {
    const player = state.player;
    const x = player.x - camera.x;
    const y = player.y - camera.y;
    const flash = player.hurtFlash > 0;
    ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
    ctx.beginPath();
    ctx.ellipse(x, y + 14, 18, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    // Spear, held out in the facing direction.
    if (player.hasSpear) {
      const angle = Math.atan2(player.faceY, player.faceX);
      ctx.strokeStyle = '#8a6a3f';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(x - Math.cos(angle) * 14, y - Math.sin(angle) * 14);
      ctx.lineTo(x + Math.cos(angle) * 30, y + Math.sin(angle) * 30 - 6);
      ctx.stroke();
      ctx.fillStyle = '#c8ccd2';
      ctx.beginPath();
      ctx.moveTo(x + Math.cos(angle) * 30, y + Math.sin(angle) * 30 - 6);
      ctx.lineTo(x + Math.cos(angle) * 40, y + Math.sin(angle) * 40 - 8);
      ctx.lineTo(x + Math.cos(angle) * 32, y + Math.sin(angle) * 32 - 2);
      ctx.closePath();
      ctx.fill();
    }
    // Cloak, hood and face: Wren, the forager of the vale.
    ctx.fillStyle = flash ? '#c96a5a' : '#2f7f7a';
    ctx.beginPath();
    ctx.moveTo(x - 14, y + 14);
    ctx.quadraticCurveTo(x - 16, y - 8, x, y - 12);
    ctx.quadraticCurveTo(x + 16, y - 8, x + 14, y + 14);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = flash ? '#c96a5a' : '#256b66';
    ctx.beginPath();
    ctx.arc(x, y - 12, 10, Math.PI, 0);
    ctx.fill();
    ctx.fillStyle = '#f2c89b';
    ctx.beginPath();
    ctx.arc(x + player.faceX * 2, y - 10 + player.faceY * 2, 6.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#a34d2d';
    ctx.beginPath();
    ctx.arc(x + player.faceX * 2, y - 13 + player.faceY * 2, 6.5, Math.PI, 0);
    ctx.fill();
    // Torch flame in the off hand.
    if (player.hasTorch) {
      const torchX = x - player.faceX * 12;
      const torchY = y + 2 - player.faceY * 12;
      ctx.strokeStyle = '#6b4a2b';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(torchX, torchY + 8);
      ctx.lineTo(torchX, torchY - 4);
      ctx.stroke();
      ctx.fillStyle = '#ffb13e';
      ctx.beginPath();
      ctx.arc(torchX, torchY - 8, 5 + Math.sin(state.time * 11) * 1.2, 0, Math.PI * 2);
      ctx.fill();
    }
    // The swing arc, bright for the frames it lasts.
    if (player.swingTimer > ATTACK_COOLDOWN - 0.16) {
      const progress = (ATTACK_COOLDOWN - player.swingTimer) / 0.16;
      ctx.strokeStyle = `rgba(255, 240, 190, ${0.9 * (1 - progress)})`;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(x, y, 46, player.swingAngle - 0.9 + progress * 1.8, player.swingAngle - 0.4 + progress * 1.8);
      ctx.stroke();
    }
  }

  function drawParticlesAndFloaters(state, camera) {
    for (const particle of state.particles) {
      ctx.globalAlpha = Math.max(0, particle.life / particle.maxLife);
      ctx.fillStyle = particle.color;
      ctx.fillRect(particle.x - camera.x - particle.size / 2, particle.y - camera.y - particle.size / 2, particle.size, particle.size);
    }
    ctx.globalAlpha = 1;
    ctx.font = 'bold 14px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const floater of state.floaters) {
      ctx.globalAlpha = Math.min(1, floater.life);
      ctx.fillStyle = floater.color;
      ctx.fillText(floater.text, floater.x - camera.x, floater.y - camera.y);
    }
    ctx.globalAlpha = 1;
  }

  function drawLighting(state, camera, info) {
    if (info.darkness <= 0) return;
    ctx.fillStyle = `rgba(7, 9, 34, ${info.darkness})`;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.globalCompositeOperation = 'lighter';
    function glow(worldX, worldY, radius, color, alpha) {
      const x = worldX - camera.x;
      const y = worldY - camera.y;
      const gradient = ctx.createRadialGradient(x, y, 8, x, y, radius);
      gradient.addColorStop(0, color.replace('A', String(alpha)));
      gradient.addColorStop(1, color.replace('A', '0'));
      ctx.fillStyle = gradient;
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const structure of state.structures) {
      if (structure.kind === 'campfire' && structure.lit) {
        glow(structure.x, structure.y, 270, 'rgba(255, 150, 50, A)', 0.55);
      }
    }
    if (state.player.hasTorch) glow(state.player.x, state.player.y, 190, 'rgba(255, 180, 80, A)', 0.4);
    glow(state.player.x, state.player.y, 110, 'rgba(200, 220, 255, A)', 0.1);
    ctx.globalCompositeOperation = 'source-over';
    // Stars and fireflies read through the dark.
    ctx.fillStyle = '#ffffff';
    for (const star of state.stars) {
      const x = star.x - camera.x;
      const y = star.y - camera.y;
      if (x < 0 || x > canvas.width || y < 0 || y > canvas.height) continue;
      ctx.globalAlpha = info.darkness * 0.9;
      ctx.beginPath();
      ctx.arc(x, y, star.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#d8ff7a';
    for (let index = 0; index < 22; index += 1) {
      const fx = state.player.x + Math.sin(state.time * 0.7 + index * 2.3) * 260 - camera.x;
      const fy = state.player.y + Math.cos(state.time * 0.5 + index * 1.7) * 180 - camera.y;
      if (fx < 0 || fx > canvas.width || fy < 0 || fy > canvas.height) continue;
      ctx.globalAlpha = 0.35 + 0.4 * Math.abs(Math.sin(state.time * 2 + index));
      ctx.beginPath();
      ctx.arc(fx, fy, 2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawRain(state) {
    if (!state.weather.raining) return;
    ctx.strokeStyle = 'rgba(200, 220, 255, 0.3)';
    ctx.lineWidth = 1.5;
    for (let index = 0; index < 70; index += 1) {
      const x = ((index * 97 + state.time * 260) % (canvas.width + 40)) - 20;
      const y = ((index * 173 + state.time * 640) % (canvas.height + 40)) - 20;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x - 6, y + 16);
      ctx.stroke();
    }
  }

  function drawItemIcon(kind, x, y) {
    if (kind === 'wood') {
      ctx.fillStyle = '#8a5a2e';
      ctx.fillRect(x - 8, y - 4, 16, 8);
      ctx.fillStyle = '#c98a4b';
      ctx.beginPath();
      ctx.arc(x + 8, y, 4, 0, Math.PI * 2);
      ctx.fill();
    } else if (kind === 'stone') {
      ctx.fillStyle = '#9aa3ad';
      ctx.beginPath();
      ctx.arc(x, y, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#c8ccd2';
      ctx.beginPath();
      ctx.arc(x - 2, y - 2, 4, 0, Math.PI * 2);
      ctx.fill();
    } else if (kind === 'fibre') {
      ctx.strokeStyle = '#c9b458';
      ctx.lineWidth = 2.5;
      for (let blade = -1; blade <= 1; blade += 1) {
        ctx.beginPath();
        ctx.moveTo(x + blade * 5, y + 7);
        ctx.lineTo(x + blade * 6, y - 8);
        ctx.stroke();
      }
    } else if (kind === 'berry') {
      ctx.fillStyle = '#e05656';
      ctx.beginPath();
      ctx.arc(x - 4, y + 2, 4.5, 0, Math.PI * 2);
      ctx.arc(x + 4, y - 2, 4.5, 0, Math.PI * 2);
      ctx.arc(x + 1, y + 5, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#3d7a33';
      ctx.fillRect(x - 1, y - 9, 2, 4);
    } else if (kind === 'meat') {
      ctx.fillStyle = '#e08a7a';
      ctx.beginPath();
      ctx.ellipse(x, y, 9, 6, -0.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f5d7d0';
      ctx.beginPath();
      ctx.arc(x + 8, y - 4, 3, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = '#e08a3c';
      ctx.beginPath();
      ctx.arc(x, y, 9, 0, Math.PI);
      ctx.lineTo(x - 9, y + 6);
      ctx.lineTo(x + 9, y + 6);
      ctx.closePath();
      ctx.fill();
    }
  }

  function drawHud(state, screen, info) {
    const width = canvas.width;
    const height = canvas.height;
    const player = state.player;

    // Top-left: health and hunger.
    bar(16, 14, 210, 22, player.health / 100, '#d94f3d', `HP ${Math.ceil(player.health)}`);
    bar(16, 42, 210, 22, player.hunger / 100, '#e8a33d', `Hunger ${Math.ceil(player.hunger)}`);

    // Top-centre: the day, the clock and the phase.
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 17px system-ui, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.shadowColor = 'rgba(0, 0, 0, 0.6)';
    ctx.shadowBlur = 4;
    const phaseIcon = info.phase === 'night' ? '☾' : info.phase === 'day' ? '☀' : '◐';
    ctx.fillText(`Day ${info.day}  ·  ${info.clock}  ${phaseIcon}`, width / 2, 26);
    ctx.font = '13px system-ui, sans-serif';
    ctx.fillStyle = '#ffe9b0';
    ctx.fillText(`Score ${state.score}`, width / 2, 48);
    ctx.shadowBlur = 0;

    // The objective line, under the clock.
    const objective = info.night
      ? 'Night — stay near your campfire, spear ready'
      : 'Day — gather wood, stone and berries before dark';
    ctx.font = '13px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(255, 248, 224, 0.92)';
    ctx.textAlign = 'center';
    ctx.fillText(objective, width / 2, 70);

    // The toast message.
    if (state.message) {
      ctx.font = 'bold 14px system-ui, sans-serif';
      const messageWidth = ctx.measureText(state.message).width + 24;
      roundRect(width / 2 - messageWidth / 2, 84, messageWidth, 28, 14);
      ctx.fillStyle = 'rgba(8, 12, 8, 0.66)';
      ctx.fill();
      ctx.fillStyle = '#fff8e0';
      ctx.fillText(state.message, width / 2, 99);
    }

    // Bottom-left: the inventory.
    let slotX = 16;
    const slotY = height - SLOT - 14;
    for (const kind of INVENTORY_ORDER) {
      roundRect(slotX, slotY, SLOT, SLOT, 9);
      ctx.fillStyle = 'rgba(8, 12, 8, 0.62)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 248, 224, 0.35)';
      ctx.lineWidth = 1;
      ctx.stroke();
      drawItemIcon(kind, slotX + SLOT / 2, slotY + 18);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 13px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(String(state.inventory[kind] ?? 0), slotX + SLOT / 2, slotY + SLOT - 8);
      slotX += SLOT + SLOT_GAP;
    }
    ctx.fillStyle = 'rgba(255, 248, 224, 0.85)';
    ctx.font = '11px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('Q eat · click or Space to gather / fight', 16, slotY - 8);

    // Bottom-right: the crafting buttons.
    const layout = hudLayout(width, height);
    for (const button of layout.craftButtons) {
      const recipe = button.recipe;
      const affordable = RECIPES.indexOf(recipe) >= 0 && canCraftCheck(state, recipe);
      roundRect(button.x, button.y, button.w, button.h, 9);
      ctx.fillStyle = affordable ? 'rgba(20, 44, 26, 0.78)' : 'rgba(8, 12, 8, 0.55)';
      ctx.fill();
      ctx.strokeStyle = affordable ? '#8fce62' : 'rgba(255, 248, 224, 0.3)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = affordable ? '#ffffff' : 'rgba(255, 255, 255, 0.6)';
      ctx.font = 'bold 13px system-ui, sans-serif';
      ctx.textAlign = 'left';
      const keyNumber = RECIPES.indexOf(recipe) + 1;
      ctx.fillText(`[${keyNumber}] ${recipe.name}`, button.x + 10, button.y + 17);
      ctx.font = '11px system-ui, sans-serif';
      ctx.fillStyle = affordable ? '#cfe8b0' : 'rgba(255, 255, 255, 0.5)';
      ctx.fillText(costText(recipe), button.x + 10, button.y + 35);
      ctx.font = '10px system-ui, sans-serif';
      ctx.fillStyle = 'rgba(255, 248, 224, 0.7)';
      ctx.fillText(recipe.hint, button.x + 10, button.y + 48);
    }
  }

  function canCraftCheck(state, recipe) {
    for (const [item, count] of Object.entries(recipe.cost)) {
      if ((state.inventory[item] ?? 0) < count) return false;
    }
    if (recipe.needsFire) {
      for (const structure of state.structures) {
        if (structure.kind === 'campfire' && structure.lit) {
          const distance = Math.hypot(structure.x - state.player.x, structure.y - state.player.y);
          if (distance <= 220) return true;
        }
      }
      return false;
    }
    return true;
  }

  function veil(lines, title) {
    ctx.fillStyle = 'rgba(8, 12, 26, 0.72)';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffe9b0';
    ctx.font = 'bold 58px Georgia, serif';
    ctx.fillText(title, canvas.width / 2, canvas.height / 2 - 130);
    ctx.fillStyle = '#ffffff';
    ctx.font = '17px Georgia, serif';
    lines.forEach((line, index) => {
      ctx.fillText(line, canvas.width / 2, canvas.height / 2 - 62 + index * 28);
    });
  }

  function drawOverlay(state, screen, best) {
    if (screen === SCREEN_TITLE) {
      veil(
        [
          'Wren, a forager of the vale, must live through three nights.',
          'Gather wood, stone, fibre and berries by day. Build a campfire before dark —',
          'the ember wolves keep their distance from its light.',
          '',
          'WASD / arrows — walk      Click or Space — gather & fight',
          'Q — eat      1-4 — craft      P — pause',
          '',
          'Press SPACE or click to begin',
        ],
        'EMBERFALL VALE',
      );
      if (best > 0) {
        ctx.fillStyle = '#ffe9b0';
        ctx.font = '15px system-ui, sans-serif';
        ctx.fillText(`Best so far: ${best} day${best === 1 ? '' : 's'} survived`, canvas.width / 2, canvas.height / 2 + 118);
      }
    } else if (screen === SCREEN_PAUSED) {
      veil(['The vale waits for no one — but it will wait for you.', '', 'Press P to carry on'], 'PAUSED');
    } else if (screen === SCREEN_OVER) {
      veil(
        [
          `The vale claims another on day ${state.day}.`,
          `Gathered ${state.stats.gathered} · built ${state.stats.built} · wolves driven off ${state.stats.kills}`,
          `Score ${state.score}   ·   Best ${best} day${best === 1 ? '' : 's'}`,
          '',
          'Press SPACE to try again',
        ],
        'THE NIGHT WINS',
      );
    } else if (screen === SCREEN_WIN) {
      veil(
        [
          'Three nights behind you — the dawn is yours.',
          `Gathered ${state.stats.gathered} · built ${state.stats.built} · wolves driven off ${state.stats.kills}`,
          `Score ${state.score}   ·   Best ${best} day${best === 1 ? '' : 's'}`,
          '',
          'Press SPACE to play again',
        ],
        'YOU SURVIVED THE VALE',
      );
    }
  }

  function cameraFor(state) {
    const width = canvas.width;
    const height = canvas.height;
    const camera = {
      x: Math.max(0, Math.min(WORLD_WIDTH - width, state.player.x - width / 2)),
      y: Math.max(0, Math.min(WORLD_HEIGHT - height, state.player.y - height / 2)),
    };
    // A world smaller than the view centres instead of clamping to a corner.
    if (WORLD_WIDTH < width) camera.x = (WORLD_WIDTH - width) / 2;
    if (WORLD_HEIGHT < height) camera.y = (WORLD_HEIGHT - height) / 2;
    return camera;
  }

  /** Turn a canvas point into the world point under it, for aiming a swing. */
  function screenToWorld(state, screenX, screenY) {
    const camera = cameraFor(state);
    return { x: screenX + camera.x, y: screenY + camera.y };
  }

  function draw(state, screen, best) {
    const { width, height } = resize();
    const info = cycleInfo(state.time);
    const camera = cameraFor(state);

    drawGround(camera);
    drawPond(state, camera);
    drawDecor(state, camera);
    for (const resource of state.resources) drawResource(resource, camera);
    for (const structure of state.structures) drawCampfire(structure, camera);
    for (const wolf of state.wolves) drawWolf(wolf, camera);
    drawPlayer(state, camera);
    drawParticlesAndFloaters(state, camera);
    drawLighting(state, camera, info);
    drawRain(state);
    drawHud(state, screen, info);
    if (screen !== SCREEN_PLAY) drawOverlay(state, screen, best);
  }

  return { draw, screenToWorld };
}
