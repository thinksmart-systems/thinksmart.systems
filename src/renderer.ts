import { renderEmblemMask } from './brand';
import {
  FULLSCREEN_VERT,
  JFA_COMBINE_FRAG,
  JFA_SEED_FRAG,
  JFA_STEP_FRAG,
  SDF_SMOOTH_FRAG,
} from './shaders/jfa.glsl';
import { TITANIUM_FRAG } from './shaders/titanium.glsl';

const SDF_SIZE = 1024;
const REST_YAW = -0.22;
const REST_PITCH = 0.11;

interface ProgramBundle {
  seed: WebGLProgram;
  step: WebGLProgram;
  combine: WebGLProgram;
  smooth: WebGLProgram;
  render: WebGLProgram;
}

function compileShader(gl: WebGL2RenderingContext, type: number, source: string): WebGLShader {
  const shader = gl.createShader(type);
  if (!shader) throw new Error('Unable to allocate WebGL shader');
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const info = gl.getShaderInfoLog(shader) || 'Unknown shader compile error';
    gl.deleteShader(shader);
    throw new Error(info);
  }
  return shader;
}

function createProgram(gl: WebGL2RenderingContext, vsSource: string, fsSource: string): WebGLProgram {
  const vs = compileShader(gl, gl.VERTEX_SHADER, vsSource);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fsSource);
  const prog = gl.createProgram();
  if (!prog) throw new Error('Unable to allocate WebGL program');
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    const info = gl.getProgramInfoLog(prog) || 'Unknown program link error';
    gl.deleteProgram(prog);
    throw new Error(info);
  }
  return prog;
}

function createRgba8Texture(gl: WebGL2RenderingContext, size: number): WebGLTexture {
  const tex = gl.createTexture();
  if (!tex) throw new Error('Unable to allocate WebGL texture');
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, size, size, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  return tex;
}

export class TitaniumEmblemRenderer {
  private readonly stage: HTMLElement;
  private readonly canvas: HTMLCanvasElement;
  private readonly gl: WebGL2RenderingContext;
  private readonly programs: ProgramBundle;
  private readonly vao: WebGLVertexArrayObject;
  private readonly sdfTexture: WebGLTexture;

  private rafId: number | null = null;
  private disposed = false;
  private paused = false;
  private reducedMotion = false;
  private contextLost = false;

  // Interactive orbital state & inertial spring physics
  private yaw = REST_YAW;
  private pitch = REST_PITCH;
  private yawTarget = REST_YAW;
  private pitchTarget = REST_PITCH;
  private velYaw = 0;
  private velPitch = 0;

  private hoverTiltX = 0;
  private hoverTiltY = 0;
  private hoverTargetX = 0;
  private hoverTargetY = 0;

  private dragging = false;
  private activePointerId: number | null = null;
  private lastPointerX = 0;
  private lastPointerY = 0;

  private startTimeMs = performance.now();
  private lastFrameMs = performance.now();

  constructor(stage: HTMLElement, canvas: HTMLCanvasElement) {
    this.stage = stage;
    this.canvas = canvas;

    const gl = canvas.getContext('webgl2', {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: false,
    });
    if (!gl) {
      throw new Error('WebGL2 unavailable');
    }
    this.gl = gl;

    const vao = gl.createVertexArray();
    if (!vao) throw new Error('Unable to create VAO');
    this.vao = vao;

    this.programs = {
      seed: createProgram(gl, FULLSCREEN_VERT, JFA_SEED_FRAG),
      step: createProgram(gl, FULLSCREEN_VERT, JFA_STEP_FRAG),
      combine: createProgram(gl, FULLSCREEN_VERT, JFA_COMBINE_FRAG),
      smooth: createProgram(gl, FULLSCREEN_VERT, SDF_SMOOTH_FRAG),
      render: createProgram(gl, FULLSCREEN_VERT, TITANIUM_FRAG),
    };

    this.sdfTexture = this.buildSdfTexture();
    this.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    this.resize();
    this.bindEvents();
  }

  private buildSdfTexture(): WebGLTexture {
    const gl = this.gl;
    const maskCanvas = renderEmblemMask(SDF_SIZE);

    const maskTex = createRgba8Texture(gl, SDF_SIZE);
    gl.bindTexture(gl.TEXTURE_2D, maskTex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, maskCanvas);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);

    const texA = createRgba8Texture(gl, SDF_SIZE);
    const texB = createRgba8Texture(gl, SDF_SIZE);
    const texOutDist = createRgba8Texture(gl, SDF_SIZE);
    const texInDist = createRgba8Texture(gl, SDF_SIZE);
    const texRawSdf = createRgba8Texture(gl, SDF_SIZE);
    const texSmoothSdf = createRgba8Texture(gl, SDF_SIZE);

    const fbo = gl.createFramebuffer();
    if (!fbo) throw new Error('Unable to create JFA framebuffer');

    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.viewport(0, 0, SDF_SIZE, SDF_SIZE);
    gl.bindVertexArray(this.vao);

    const runJfaPass = (seedInside: number, destTex: WebGLTexture) => {
      // Seed pass -> texA
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texA, 0);
      gl.useProgram(this.programs.seed);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, maskTex);
      gl.uniform1i(gl.getUniformLocation(this.programs.seed, 'uMask'), 0);
      gl.uniform1i(gl.getUniformLocation(this.programs.seed, 'uSeedInside'), seedInside);
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      let src = texA;
      let dst = texB;
      gl.useProgram(this.programs.step);
      const uSrcLoc = gl.getUniformLocation(this.programs.step, 'uSrc');
      const uStepLoc = gl.getUniformLocation(this.programs.step, 'uStep');
      const uResLoc = gl.getUniformLocation(this.programs.step, 'uTexRes');
      gl.uniform1i(uResLoc, SDF_SIZE);

      for (let step = SDF_SIZE >> 1; step >= 1; step >>= 1) {
        const finalTarget = step === 1 ? destTex : dst;
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, finalTarget, 0);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, src);
        gl.uniform1i(uSrcLoc, 0);
        gl.uniform1i(uStepLoc, step);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        [src, dst] = [dst, src];
      }
    };

    runJfaPass(0, texOutDist);
    runJfaPass(1, texInDist);

    // Combine outside and inside distances -> 16-bit packed signed distance
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texRawSdf, 0);
    gl.useProgram(this.programs.combine);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, texOutDist);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, texInDist);
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, maskTex);
    gl.uniform1i(gl.getUniformLocation(this.programs.combine, 'uDistOut'), 0);
    gl.uniform1i(gl.getUniformLocation(this.programs.combine, 'uDistIn'), 1);
    gl.uniform1i(gl.getUniformLocation(this.programs.combine, 'uMask'), 2);
    gl.uniform1i(gl.getUniformLocation(this.programs.combine, 'uTexRes'), SDF_SIZE);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    // C2 multi-pass smoothing removes discrete 1024px JFA Voronoi ripples on specular bevels
    gl.useProgram(this.programs.smooth);
    const uSmoothSdf = gl.getUniformLocation(this.programs.smooth, 'uSdf');
    gl.uniform1i(gl.getUniformLocation(this.programs.smooth, 'uTexRes'), SDF_SIZE);

    // Pass 1: texRawSdf -> texSmoothSdf
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texSmoothSdf, 0);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, texRawSdf);
    gl.uniform1i(uSmoothSdf, 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    // Pass 2: texSmoothSdf -> texRawSdf
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texRawSdf, 0);
    gl.bindTexture(gl.TEXTURE_2D, texSmoothSdf);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    // Pass 3: texRawSdf -> texSmoothSdf
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texSmoothSdf, 0);
    gl.bindTexture(gl.TEXTURE_2D, texRawSdf);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    // Cleanup temporary JFA textures & FBO
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.deleteFramebuffer(fbo);
    gl.deleteTexture(maskTex);
    gl.deleteTexture(texA);
    gl.deleteTexture(texB);
    gl.deleteTexture(texOutDist);
    gl.deleteTexture(texInDist);
    gl.deleteTexture(texRawSdf);

    return texSmoothSdf;
  }

  public start(): void {
    if (this.disposed || this.paused || this.contextLost) return;
    if (this.reducedMotion) {
      this.drawFrame(performance.now());
      return;
    }
    if (this.rafId === null) {
      this.lastFrameMs = performance.now();
      this.rafId = requestAnimationFrame(this.tick);
    }
  }

  public stop(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  private readonly tick = (nowMs: number): void => {
    this.rafId = null;
    if (this.disposed || this.paused || this.contextLost) return;

    this.stepPhysics(nowMs);
    this.drawFrame(nowMs);

    if (!this.reducedMotion || this.needsMotionSettle()) {
      this.rafId = requestAnimationFrame(this.tick);
    }
  };

  private needsMotionSettle(): boolean {
    return (
      this.dragging ||
      Math.abs(this.velYaw) > 0.0005 ||
      Math.abs(this.velPitch) > 0.0005 ||
      Math.abs(this.yaw - this.yawTarget) > 0.0005 ||
      Math.abs(this.pitch - this.pitchTarget) > 0.0005 ||
      Math.abs(this.hoverTiltX - this.hoverTargetX) > 0.0005 ||
      Math.abs(this.hoverTiltY - this.hoverTargetY) > 0.0005
    );
  }

  private stepPhysics(nowMs: number): void {
    const dt = Math.min(0.05, Math.max(0.001, (nowMs - this.lastFrameMs) * 0.001));
    this.lastFrameMs = nowMs;

    if (!this.dragging) {
      const damping = Math.exp(-5.2 * dt);
      this.yawTarget += this.velYaw;
      this.pitchTarget = Math.max(-1.15, Math.min(1.15, this.pitchTarget + this.velPitch));
      this.velYaw *= damping;
      this.velPitch *= damping;
    }

    const follow = 1.0 - Math.exp(-12.0 * dt);
    this.yaw += (this.yawTarget - this.yaw) * follow;
    this.pitch += (this.pitchTarget - this.pitch) * follow;

    const hoverFollow = 1.0 - Math.exp(-6.5 * dt);
    this.hoverTiltX += (this.hoverTargetX - this.hoverTiltX) * hoverFollow;
    this.hoverTiltY += (this.hoverTargetY - this.hoverTiltY) * hoverFollow;
  }

  private drawFrame(nowMs: number): void {
    if (this.contextLost) return;
    const gl = this.gl;
    const t = (nowMs - this.startTimeMs) * 0.001;

    const idleYaw = this.reducedMotion || this.dragging ? 0.0 : Math.sin(t * 0.35) * 0.055;
    const idlePitch = this.reducedMotion || this.dragging ? 0.0 : Math.cos(t * 0.27) * 0.025;

    const finalYaw = this.yaw + this.hoverTiltX * 0.30 + idleYaw;
    const finalPitch = this.pitch + this.hoverTiltY * 0.22 + idlePitch;

    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.useProgram(this.programs.render);
    gl.bindVertexArray(this.vao);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.sdfTexture);

    gl.uniform1i(gl.getUniformLocation(this.programs.render, 'uSdf'), 0);
    gl.uniform1f(gl.getUniformLocation(this.programs.render, 'uTexRes'), SDF_SIZE);
    gl.uniform2f(
      gl.getUniformLocation(this.programs.render, 'uResolution'),
      this.canvas.width,
      this.canvas.height,
    );
    gl.uniform2f(gl.getUniformLocation(this.programs.render, 'uRot'), finalYaw, finalPitch);
    gl.uniform2f(
      gl.getUniformLocation(this.programs.render, 'uLightDrift'),
      this.hoverTiltX * 0.55,
      -this.hoverTiltY * 0.45,
    );
    gl.uniform1f(gl.getUniformLocation(this.programs.render, 'uTime'), t);
    gl.uniform1f(
      gl.getUniformLocation(this.programs.render, 'uReducedMotion'),
      this.reducedMotion ? 1.0 : 0.0,
    );

    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  private readonly resize = (): void => {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = Math.max(1, Math.round(this.stage.clientWidth * dpr));
    const height = Math.max(1, Math.round(this.stage.clientHeight * dpr));
    if (this.canvas.width !== width || this.canvas.height !== height) {
      this.canvas.width = width;
      this.canvas.height = height;
      if (this.reducedMotion) {
        this.drawFrame(performance.now());
      }
    }
  };

  private bindEvents(): void {
    window.addEventListener('resize', this.resize, { passive: true });
    document.addEventListener('visibilitychange', this.onVisibilityChange);

    // Pause WebGL rendering cleanly when browser skips rendering via content-visibility: auto
    this.stage.addEventListener('contentvisibilityautostatechange', (e: Event) => {
      const skipped = (e as Event & { skipped?: boolean }).skipped ?? false;
      this.setPaused(skipped || document.hidden);
    });

    if (!('contentVisibility' in document.documentElement.style)) {
      const observer = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            this.setPaused(!entry.isIntersecting || document.hidden);
          }
        },
        { rootMargin: '120px' },
      );
      observer.observe(this.stage);
    }

    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    motionQuery.addEventListener('change', (e) => {
      this.reducedMotion = e.matches;
      if (this.reducedMotion) {
        this.stop();
        this.drawFrame(performance.now());
      } else {
        this.start();
      }
    });

    this.stage.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      this.dragging = true;
      this.activePointerId = e.pointerId;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      this.velYaw = 0;
      this.velPitch = 0;
      this.stage.classList.add('is-dragging');
      this.stage.setPointerCapture(e.pointerId);
      this.ensureLoop();
    });

    this.stage.addEventListener('pointermove', (e) => {
      const rect = this.stage.getBoundingClientRect();
      const nx = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
      const ny = ((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 - 1;
      this.hoverTargetX = nx;
      this.hoverTargetY = ny;

      if (this.dragging && e.pointerId === this.activePointerId) {
        const dx = e.clientX - this.lastPointerX;
        const dy = e.clientY - this.lastPointerY;
        this.lastPointerX = e.clientX;
        this.lastPointerY = e.clientY;

        const sens = 0.0068;
        this.velYaw = dx * sens;
        this.velPitch = dy * sens;
        this.yawTarget += this.velYaw;
        this.pitchTarget = Math.max(-1.15, Math.min(1.15, this.pitchTarget + this.velPitch));
      }
      this.ensureLoop();
    });

    const endDrag = (e: PointerEvent) => {
      if (!this.dragging || e.pointerId !== this.activePointerId) return;
      this.dragging = false;
      this.activePointerId = null;
      this.stage.classList.remove('is-dragging');
      if (this.stage.hasPointerCapture(e.pointerId)) {
        this.stage.releasePointerCapture(e.pointerId);
      }
      this.ensureLoop();
    };

    this.stage.addEventListener('pointerup', endDrag);
    this.stage.addEventListener('pointercancel', endDrag);
    this.stage.addEventListener('pointerleave', () => {
      this.hoverTargetX = 0;
      this.hoverTargetY = 0;
      this.ensureLoop();
    });

    this.stage.addEventListener('dblclick', () => {
      this.velYaw = 0;
      this.velPitch = 0;
      this.yawTarget = REST_YAW;
      this.pitchTarget = REST_PITCH;
      this.ensureLoop();
    });

    this.canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.contextLost = true;
      this.stop();
    });

    this.canvas.addEventListener('webglcontextrestored', () => {
      this.contextLost = false;
      this.start();
    });
  }

  private ensureLoop(): void {
    if (!this.disposed && !this.paused && !this.contextLost && this.rafId === null) {
      this.lastFrameMs = performance.now();
      this.rafId = requestAnimationFrame(this.tick);
    }
  }

  private readonly onVisibilityChange = (): void => {
    this.setPaused(document.hidden);
  };

  private setPaused(nextPaused: boolean): void {
    if (this.paused === nextPaused) return;
    this.paused = nextPaused;
    if (nextPaused) {
      this.stop();
    } else {
      this.start();
    }
  }
}
