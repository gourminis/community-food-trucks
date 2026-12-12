import React, { useEffect, useRef } from 'react';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  color: string;
  alpha: number;
  baseAlpha: number;
  pulseSpeed: number;
  shape: 'circle' | 'sparkle';
}

/**
 * FoodieParticleBackground
 * 
 * High-performance, lightweight Canvas-based interactive background.
 * Features floating particles themed around warm food truck colors (amber, gold, orange, emerald).
 * Dynamically reacts to mouse movement (particles drift away or glow near cursor)
 * and page scrolling (adds gentle momentum), creating a playful atmosphere without blocking UI clicks.
 */
export function FoodieParticleBackground() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animationFrameId: number;
    let width = 0;
    let height = 0;

    // Mouse coordinates tracking
    let mouseX = -1000;
    let mouseY = -1000;
    let targetMouseX = -1000;
    let targetMouseY = -1000;

    // Scroll momentum tracking
    let lastScrollY = window.scrollY;
    let scrollVelocity = 0;

    const PARTICLE_COLORS = [
      '#f59e0b', // Amber 500
      '#f97316', // Orange 500
      '#fbbf24', // Gold 400
      '#10b981', // Emerald 500
      '#ec4899', // Pink 500
    ];

    let particles: Particle[] = [];

    const resize = () => {
      width = canvas.width = window.innerWidth;
      height = canvas.height = Math.max(document.body.scrollHeight, window.innerHeight);

      // Scale particle count based on screen width
      const particleCount = Math.min(Math.floor((width * window.innerHeight) / 18000), 55);

      particles = Array.from({ length: particleCount }, () => {
        const color = PARTICLE_COLORS[Math.floor(Math.random() * PARTICLE_COLORS.length)];
        const baseAlpha = Math.random() * 0.35 + 0.15;

        return {
          x: Math.random() * width,
          y: Math.random() * height,
          vx: (Math.random() - 0.5) * 0.6,
          vy: (Math.random() - 0.5) * 0.6 - 0.2, // Default subtle upward drift
          radius: Math.random() * 2.5 + 1.2,
          color,
          alpha: baseAlpha,
          baseAlpha,
          pulseSpeed: Math.random() * 0.02 + 0.005,
          shape: Math.random() > 0.8 ? 'sparkle' : 'circle',
        };
      });
    };

    resize();

    // Event Handlers for Mouse & Touch Hover Interaction
    const handleMouseMove = (e: MouseEvent) => {
      targetMouseX = e.clientX;
      targetMouseY = e.clientY + window.scrollY;
    };

    const handleMouseLeave = () => {
      targetMouseX = -1000;
      targetMouseY = -1000;
    };

    // Event Handler for Scroll Interaction
    const handleScroll = () => {
      const currentScrollY = window.scrollY;
      const delta = currentScrollY - lastScrollY;
      scrollVelocity = delta * 0.15;
      lastScrollY = currentScrollY;
    };

    window.addEventListener('resize', resize, { passive: true });
    window.addEventListener('mousemove', handleMouseMove, { passive: true });
    window.addEventListener('mouseleave', handleMouseLeave, { passive: true });
    window.addEventListener('scroll', handleScroll, { passive: true });

    // Draw 4-point sparkle icon
    const drawSparkle = (x: number, y: number, radius: number, color: string, alpha: number) => {
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(x, y - radius * 2);
      ctx.quadraticCurveTo(x, y, x + radius * 2, y);
      ctx.quadraticCurveTo(x, y, x, y + radius * 2);
      ctx.quadraticCurveTo(x, y, x - radius * 2, y);
      ctx.quadraticCurveTo(x, y, x, y - radius * 2);
      ctx.fill();
      ctx.restore();
    };

    // Main 60fps Animation Loop
    const render = () => {
      // Smoothly interpolate mouse position
      mouseX += (targetMouseX - mouseX) * 0.1;
      mouseY += (targetMouseY - mouseY) * 0.1;

      // Decay scroll velocity
      scrollVelocity *= 0.92;

      ctx.clearRect(0, 0, width, height);

      // Render & Update Particles
      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];

        // Apply velocities + scroll displacement momentum
        p.x += p.vx;
        p.y += p.vy - scrollVelocity;

        // Wrap around screen edges
        if (p.x < 0) p.x = width;
        if (p.x > width) p.x = 0;
        if (p.y < 0) p.y = height;
        if (p.y > height) p.y = 0;

        // Interactive Mouse Distance Effect
        const dx = mouseX - p.x;
        const dy = mouseY - p.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        const maxDist = 180;

        let renderAlpha = p.baseAlpha + Math.sin(Date.now() * p.pulseSpeed) * 0.1;

        if (dist < maxDist) {
          const force = (1 - dist / maxDist) * 1.8;
          // Gently push particles away from mouse
          p.x -= (dx / dist) * force * 1.2;
          p.y -= (dy / dist) * force * 1.2;
          // Glow up when mouse is near
          renderAlpha = Math.min(1, renderAlpha + (1 - dist / maxDist) * 0.5);
        }

        // Clamp alpha
        renderAlpha = Math.max(0.05, Math.min(0.85, renderAlpha));

        // Draw particle
        if (p.shape === 'sparkle') {
          drawSparkle(p.x, p.y, p.radius, p.color, renderAlpha);
        } else {
          ctx.save();
          ctx.globalAlpha = renderAlpha;
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
          ctx.fill();

          // Soft glow ring for larger particles
          if (p.radius > 2.2) {
            ctx.strokeStyle = p.color;
            ctx.lineWidth = 0.5;
            ctx.globalAlpha = renderAlpha * 0.4;
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.radius * 2.2, 0, Math.PI * 2);
            ctx.stroke();
          }
          ctx.restore();
        }
      }

      animationFrameId = requestAnimationFrame(render);
    };

    render();

    return () => {
      cancelAnimationFrame(animationFrameId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseleave', handleMouseLeave);
      window.removeEventListener('scroll', handleScroll);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      className="fixed inset-0 w-full h-full pointer-events-none z-0 opacity-80 transition-opacity duration-500"
      aria-hidden="true"
    />
  );
}
