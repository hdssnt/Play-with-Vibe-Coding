import { Cucumber, Kitten, PawPrint, Point, SparkleParticle, ToyType } from './types';

function roundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

export function drawPlayMatBackground(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number
) {
  // Warm sunlit cream base
  const grad = ctx.createLinearGradient(0, 0, width, height);
  grad.addColorStop(0, '#FCF8F0');
  grad.addColorStop(0.55, '#F9F3E6');
  grad.addColorStop(1, '#F3EBD9');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Subtle diagonal afternoon sunbeams
  ctx.save();
  ctx.fillStyle = 'rgba(255, 252, 240, 0.45)';
  ctx.beginPath();
  ctx.moveTo(width * 0.1, 0);
  ctx.lineTo(width * 0.34, 0);
  ctx.lineTo(width * 0.62, height);
  ctx.lineTo(width * 0.38, height);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(width * 0.56, 0);
  ctx.lineTo(width * 0.72, 0);
  ctx.lineTo(width * 0.96, height);
  ctx.lineTo(width * 0.8, height);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Gentle woven rug dot pattern
  const spacing = 46;
  ctx.fillStyle = 'rgba(180, 156, 128, 0.14)';
  for (let y = 24; y < height; y += spacing) {
    for (let x = 24; x < width; x += spacing) {
      ctx.beginPath();
      ctx.arc(x, y, 1.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Cozy stitched play-mat inner border
  const inset = Math.min(20, Math.max(12, width * 0.018));
  ctx.save();
  ctx.strokeStyle = 'rgba(196, 168, 134, 0.35)';
  ctx.lineWidth = 2;
  ctx.setLineDash([8, 8]);
  roundedRectPath(ctx, inset, inset, width - inset * 2, height - inset * 2, 22);
  ctx.stroke();
  ctx.restore();
}

export function drawCucumber(ctx: CanvasRenderingContext2D, cucumber: Cucumber) {
  ctx.save();
  ctx.translate(cucumber.x, cucumber.y);
  ctx.rotate(cucumber.angle);

  // Soft shadow on the rug
  ctx.fillStyle = 'rgba(68, 50, 38, 0.15)';
  ctx.beginPath();
  ctx.ellipse(0, 6, 27, 9, 0, 0, Math.PI * 2);
  ctx.fill();

  // Slightly curved green cucumber silhouette
  const bodyGrad = ctx.createLinearGradient(-26, -12, 26, 12);
  bodyGrad.addColorStop(0, '#74C365');
  bodyGrad.addColorStop(0.55, '#52A447');
  bodyGrad.addColorStop(1, '#3A7D34');

  ctx.fillStyle = bodyGrad;
  ctx.strokeStyle = '#2B5B27';
  ctx.lineWidth = 1.8;

  ctx.beginPath();
  ctx.moveTo(-24, 1);
  ctx.bezierCurveTo(-24, -10, 24, -11, 25, 0);
  ctx.bezierCurveTo(25, 10, -24, 11, -24, 1);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Clip interior for stripes and bumps
  ctx.save();
  ctx.clip();

  // Darker green ridges
  ctx.strokeStyle = 'rgba(38, 92, 34, 0.42)';
  ctx.lineWidth = 1.5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-20, -2);
  ctx.quadraticCurveTo(0, -6, 20, -2);
  ctx.moveTo(-18, 3);
  ctx.quadraticCurveTo(0, 1, 19, 3);
  ctx.stroke();

  // Soft glossy highlight
  ctx.strokeStyle = 'rgba(218, 247, 198, 0.5)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-16, -5.5);
  ctx.quadraticCurveTo(0, -8, 14, -5.5);
  ctx.stroke();

  // Tiny cucumber bumps
  ctx.fillStyle = 'rgba(38, 92, 34, 0.5)';
  const bumps: [number, number][] = [
    [-12, -1],
    [-4, 4],
    [5, -3],
    [13, 2],
    [0, 0.5],
  ];
  for (const [bx, by] of bumps) {
    ctx.beginPath();
    ctx.arc(bx, by, 1.15, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Little stem nub on the right end
  ctx.fillStyle = '#7C8E3E';
  ctx.strokeStyle = '#4B5923';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(24, -1.5);
  ctx.quadraticCurveTo(29, -3.5, 30, -0.5);
  ctx.quadraticCurveTo(29, 2, 24, 1.5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.restore();
}

export function drawPawPrints(ctx: CanvasRenderingContext2D, pawPrints: PawPrint[]) {
  for (const paw of pawPrints) {
    const progress = paw.age / paw.maxAge;
    const alpha = Math.max(0, (1 - progress) * (1 - progress) * 0.45);
    if (alpha <= 0.01) continue;

    ctx.save();
    ctx.translate(paw.x, paw.y);
    ctx.rotate(paw.angle + Math.PI / 2);
    ctx.scale(paw.scale, paw.scale);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = paw.color;

    // Main pad
    ctx.beginPath();
    ctx.ellipse(0, 2.5, 4.2, 3.3, 0, 0, Math.PI * 2);
    ctx.fill();

    // Four tiny toe beans
    const toes: [number, number][] = [
      [-4.6, -2.1],
      [-1.7, -4.1],
      [1.7, -4.1],
      [4.6, -2.1],
    ];
    for (const [tx, ty] of toes) {
      ctx.beginPath();
      ctx.ellipse(tx, ty, 1.55, 2.0, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }
}

export function drawSparkles(ctx: CanvasRenderingContext2D, particles: SparkleParticle[]) {
  for (const p of particles) {
    const t = p.age / p.maxAge;
    const alpha = Math.max(0, 1 - t);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.globalAlpha = alpha;

    if (p.kind === 'ring') {
      ctx.strokeStyle = p.color;
      ctx.lineWidth = 2.5 * (1 - t);
      ctx.beginPath();
      ctx.arc(0, 0, p.size * (0.4 + t * 1.4), 0, Math.PI * 2);
      ctx.stroke();
    } else if (p.kind === 'heart') {
      const s = p.size * (0.85 + Math.sin(t * Math.PI) * 0.35);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.moveTo(0, s * 0.35);
      ctx.bezierCurveTo(-s * 0.65, -s * 0.25, -s * 0.7, -s * 0.9, 0, -s * 0.35);
      ctx.bezierCurveTo(s * 0.7, -s * 0.9, s * 0.65, -s * 0.25, 0, s * 0.35);
      ctx.fill();
    } else {
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(0, 0, p.size * (1 - t * 0.4), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

export function drawCursorToy(
  ctx: CanvasRenderingContext2D,
  pos: Point,
  trail: Point[],
  toyType: ToyType,
  rotation: number,
  time: number
) {
  if (toyType === 'yarn') {
    // Trailing wavy yarn thread
    if (trail.length > 2) {
      ctx.save();
      ctx.strokeStyle = '#E06D53';
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(trail[0].x, trail[0].y);
      for (let i = 1; i < trail.length; i++) {
        const prev = trail[i - 1];
        const curr = trail[i];
        const midX = (prev.x + curr.x) / 2;
        const midY = (prev.y + curr.y) / 2;
        ctx.quadraticCurveTo(prev.x, prev.y, midX, midY);
      }
      ctx.lineTo(pos.x, pos.y);
      ctx.stroke();
      ctx.restore();
    }

    // Soft drop shadow
    ctx.save();
    ctx.fillStyle = 'rgba(72, 52, 38, 0.14)';
    ctx.beginPath();
    ctx.ellipse(pos.x, pos.y + 13, 15, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Rolling yarn ball
    ctx.save();
    ctx.translate(pos.x, pos.y);
    ctx.rotate(rotation);

    const r = 16;
    const ballGrad = ctx.createRadialGradient(-5, -5, 2, 0, 0, r);
    ballGrad.addColorStop(0, '#F79D84');
    ballGrad.addColorStop(0.65, '#E76F51');
    ballGrad.addColorStop(1, '#C95439');

    ctx.fillStyle = ballGrad;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();

    // Clip yarn strand grooves inside ball
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.clip();

    ctx.strokeStyle = 'rgba(255, 232, 224, 0.55)';
    ctx.lineWidth = 1.6;
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath();
      ctx.ellipse(0, i * 4.2, r * 1.15, 6, 0.35, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.strokeStyle = 'rgba(166, 56, 33, 0.42)';
    ctx.lineWidth = 1.5;
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath();
      ctx.ellipse(i * 4.2, 0, 6, r * 1.15, -0.4, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Crisp outline
    ctx.strokeStyle = '#9E3E28';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(0, 0, r - 0.5, 0, Math.PI * 2);
    ctx.stroke();

    ctx.restore();
  } else {
    // Feather toy cursor
    if (trail.length > 2) {
      ctx.save();
      ctx.strokeStyle = 'rgba(104, 166, 145, 0.55)';
      ctx.lineWidth = 2.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(trail[0].x, trail[0].y);
      for (let i = 1; i < trail.length; i++) {
        ctx.lineTo(trail[i].x, trail[i].y);
      }
      ctx.lineTo(pos.x, pos.y);
      ctx.stroke();
      ctx.restore();
    }

    ctx.save();
    ctx.fillStyle = 'rgba(72, 52, 38, 0.14)';
    ctx.beginPath();
    ctx.ellipse(pos.x, pos.y + 14, 14, 5.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    const sway = Math.sin(time * 7) * 0.14;
    ctx.save();
    ctx.translate(pos.x, pos.y);
    ctx.rotate(rotation * 0.25 + sway);

    const feathers: { angle: number; color: string; tip: string; len: number }[] = [
      { angle: -0.45, color: '#52B788', tip: '#2D6A4F', len: 22 },
      { angle: 0.45, color: '#F4A261', tip: '#E76F51', len: 22 },
      { angle: 0, color: '#E76F51', tip: '#F6CF7D', len: 26 },
    ];

    for (const f of feathers) {
      ctx.save();
      ctx.rotate(f.angle);
      ctx.fillStyle = f.color;
      ctx.beginPath();
      ctx.moveTo(0, 6);
      ctx.quadraticCurveTo(-8, -f.len * 0.45, 0, -f.len);
      ctx.quadraticCurveTo(8, -f.len * 0.45, 0, 6);
      ctx.fill();

      ctx.fillStyle = f.tip;
      ctx.beginPath();
      ctx.ellipse(0, -f.len * 0.68, 3.2, 5, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = 'rgba(255,255,255,0.65)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(0, 6);
      ctx.lineTo(0, -f.len * 0.85);
      ctx.stroke();
      ctx.restore();
    }

    // Little golden bell at feather base
    ctx.fillStyle = '#F4C95D';
    ctx.strokeStyle = '#9E7822';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(0, 6, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.restore();
  }
}

export function drawKitten(
  ctx: CanvasRenderingContext2D,
  kitten: Kitten,
  target: Point,
  isGameOver: boolean
) {
  const { breed, scale, runPhase, tailPhase } = kitten;
  const facingRight = Math.cos(kitten.angle) >= 0;
  const stride = Math.sin(runPhase);
  const hop = Math.abs(Math.cos(runPhase)) * 3.5;

  ctx.save();
  ctx.translate(kitten.x, kitten.y);

  // Subtle spawn pop-in ring
  if (kitten.spawnAge < 0.85) {
    const t = kitten.spawnAge / 0.85;
    ctx.save();
    ctx.strokeStyle = `rgba(231, 111, 81, ${(1 - t) * 0.55})`;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(0, 0, 22 + t * 24, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Soft ground shadow
  ctx.fillStyle = 'rgba(68, 50, 38, 0.14)';
  ctx.beginPath();
  ctx.ellipse(0, 15 * scale, (19 - hop * 0.6) * scale, 6.5 * scale, 0, 0, Math.PI * 2);
  ctx.fill();

  // Body transform (flip horizontally when running left, tilt slightly with hop)
  ctx.save();
  ctx.translate(0, -hop * scale);
  ctx.scale(facingRight ? scale : -scale, scale);

  // Swishing curved tail (behind body)
  const tailWag = Math.sin(tailPhase) * 7;
  ctx.save();
  ctx.strokeStyle = breed.pattern === 'siamese' ? breed.secondaryColor : breed.bodyColor;
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-13, 4);
  ctx.bezierCurveTo(-24, 2 + tailWag * 0.4, -27, -14 + tailWag, -19, -18 + tailWag * 0.8);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(45, 36, 30, 0.25)';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.restore();

  // Back paws (animated stride)
  const pawColor = breed.pattern === 'tuxedo' ? breed.bellyColor : breed.bodyColor;
  const drawPaw = (px: number, py: number, color: string) => {
    ctx.fillStyle = color;
    ctx.strokeStyle = '#3B2E26';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.ellipse(px, py, 4.6, 3.6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  };

  drawPaw(-11 - stride * 4.5, 11 + Math.max(0, stride) * 2, pawColor);
  drawPaw(8 + stride * 4.5, 11 + Math.max(0, -stride) * 2, pawColor);

  // Plump running body
  ctx.save();
  ctx.fillStyle = breed.bodyColor;
  ctx.strokeStyle = '#3B2E26';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.ellipse(-2, 4, 15.5, 11.5, -0.08, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Body coat pattern
  ctx.beginPath();
  ctx.ellipse(-2, 4, 14.5, 10.5, -0.08, 0, Math.PI * 2);
  ctx.clip();

  if (breed.pattern === 'tabby') {
    ctx.strokeStyle = breed.secondaryColor;
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    for (const sx of [-9, -3, 3]) {
      ctx.beginPath();
      ctx.moveTo(sx, -8);
      ctx.quadraticCurveTo(sx + 1, -1, sx - 1, 4);
      ctx.stroke();
    }
  } else if (breed.pattern === 'calico') {
    ctx.fillStyle = '#E78A4E';
    ctx.beginPath();
    ctx.arc(-8, 1, 7.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#3A3637';
    ctx.beginPath();
    ctx.arc(3, -3, 6, 0, Math.PI * 2);
    ctx.fill();
  } else if (breed.pattern === 'spotted') {
    ctx.fillStyle = breed.secondaryColor;
    ctx.beginPath();
    ctx.arc(-7, 0, 3.5, 0, Math.PI * 2);
    ctx.arc(2, 2, 2.8, 0, Math.PI * 2);
    ctx.arc(-2, -4, 2.4, 0, Math.PI * 2);
    ctx.fill();
  } else if (breed.pattern === 'tuxedo') {
    ctx.fillStyle = breed.bellyColor;
    ctx.beginPath();
    ctx.ellipse(6, 9, 8, 6.5, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Belly highlight
  ctx.fillStyle = breed.bellyColor;
  ctx.globalAlpha = 0.75;
  ctx.beginPath();
  ctx.ellipse(0, 12, 9, 4.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.restore();

  // Front paws (animated opposite phase)
  drawPaw(-5 + stride * 5, 13 + Math.max(0, -stride) * 2.2, pawColor);
  drawPaw(11 - stride * 5, 13 + Math.max(0, stride) * 2.2, pawColor);

  // Cute round head positioned slightly forward
  ctx.save();
  ctx.translate(9, -6);

  // Left & Right Ears
  const earTwitch = Math.sin(tailPhase * 1.4) * 0.05;
  const drawEar = (ex: number, ey: number, tilt: number, outerColor: string) => {
    ctx.save();
    ctx.translate(ex, ey);
    ctx.rotate(tilt);
    ctx.fillStyle = outerColor;
    ctx.strokeStyle = '#3B2E26';
    ctx.lineWidth = 1.7;
    ctx.beginPath();
    ctx.moveTo(-6, 4);
    ctx.quadraticCurveTo(-1, -11, 2, -10);
    ctx.quadraticCurveTo(6, -6, 6, 4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Inner pink ear
    ctx.fillStyle = breed.earInnerColor;
    ctx.beginPath();
    ctx.moveTo(-3, 2);
    ctx.lineTo(1, -6.5);
    ctx.lineTo(3.5, 2);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  };

  const earOuter = breed.pattern === 'siamese' ? breed.secondaryColor : breed.bodyColor;
  drawEar(-7, -9, -0.25 + earTwitch, earOuter);
  drawEar(7, -9, 0.25 - earTwitch, breed.pattern === 'calico' ? '#3A3637' : earOuter);

  // Head base
  ctx.fillStyle = breed.bodyColor;
  ctx.strokeStyle = '#3B2E26';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.ellipse(0, 0, 13.2, 11.4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Head coat details
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(0, 0, 12.2, 10.4, 0, 0, Math.PI * 2);
  ctx.clip();

  if (breed.pattern === 'tabby') {
    ctx.strokeStyle = breed.secondaryColor;
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-4, -9);
    ctx.lineTo(-2, -5.5);
    ctx.lineTo(0, -8.5);
    ctx.lineTo(2, -5.5);
    ctx.lineTo(4, -9);
    ctx.stroke();
  } else if (breed.pattern === 'siamese') {
    ctx.fillStyle = breed.secondaryColor;
    ctx.globalAlpha = 0.85;
    ctx.beginPath();
    ctx.ellipse(2, 1.5, 7.5, 5.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  } else if (breed.pattern === 'tuxedo') {
    ctx.fillStyle = breed.bellyColor;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(-9, 11);
    ctx.lineTo(11, 11);
    ctx.closePath();
    ctx.fill();
  } else if (breed.pattern === 'calico') {
    ctx.fillStyle = '#E78A4E';
    ctx.beginPath();
    ctx.arc(-7, -5, 6.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Compute eye look direction toward cursor
  const dx = target.x - kitten.x;
  const dy = target.y - kitten.y;
  const dist = Math.hypot(dx, dy) || 1;
  const lookX = ((facingRight ? dx : -dx) / dist) * 1.4;
  const lookY = (dy / dist) * 1.3;

  // Eyes (cute joyful squint on game over, wide curious eyes while chasing)
  if (isGameOver) {
    ctx.strokeStyle = breed.pattern === 'siamese' ? '#FFF8F0' : '#2D241E';
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    for (const ex of [-4, 5.5]) {
      ctx.beginPath();
      ctx.arc(ex, -0.5, 2.5, Math.PI * 1.1, Math.PI * 1.9);
      ctx.stroke();
    }
  } else {
    for (const ex of [-4, 5.5]) {
      ctx.fillStyle = breed.eyeColor;
      ctx.beginPath();
      ctx.arc(ex + lookX * 0.5, -1 + lookY * 0.5, 2.7, 0, Math.PI * 2);
      ctx.fill();

      // Glossy eye sparkle
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(ex + lookX * 0.7 - 0.8, -1.9 + lookY * 0.6, 1.0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Rosy cheeks
  ctx.fillStyle = 'rgba(244, 140, 148, 0.45)';
  ctx.beginPath();
  ctx.ellipse(-7.5, 3, 2.6, 1.6, 0, 0, Math.PI * 2);
  ctx.ellipse(8.5, 3, 2.6, 1.6, 0, 0, Math.PI * 2);
  ctx.fill();

  // Tiny triangle nose & `:3` mouth
  ctx.fillStyle = breed.noseColor;
  ctx.beginPath();
  ctx.moveTo(0.8, 1.2);
  ctx.lineTo(3, 1.2);
  ctx.lineTo(1.9, 2.8);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = breed.pattern === 'siamese' ? '#FDF8F2' : '#3B2E26';
  ctx.lineWidth = 1.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(0.4, 3.3, 1.5, 0, Math.PI);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(3.4, 3.3, 1.5, 0, Math.PI);
  ctx.stroke();

  // Delicate whiskers
  ctx.strokeStyle = 'rgba(65, 52, 44, 0.5)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(-7, 2);
  ctx.lineTo(-14, 0.5);
  ctx.moveTo(-7, 4);
  ctx.lineTo(-14, 5.2);
  ctx.moveTo(9, 2);
  ctx.lineTo(16, 0.5);
  ctx.moveTo(9, 4);
  ctx.lineTo(16, 5.2);
  ctx.stroke();

  ctx.restore(); // end head
  ctx.restore(); // end body flip/hop

  // Cute floating bubble on fresh spawn or frantic chase
  if (kitten.meowBubbleTimer > 0) {
    const t = Math.min(1, kitten.meowBubbleTimer / 1.15);
    const floatY = -36 * scale - (1 - t) * 14;
    ctx.save();
    ctx.globalAlpha = Math.min(1, t * 2.2);
    ctx.font = '600 12px "Fredoka", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#C95439';
    ctx.fillText(kitten.bubbleText || 'mew!', 0, floatY);
    ctx.restore();
  }

  ctx.restore();
}
