/**
 * The sparkles of the original home page in one WebGL2 draw call: its small rising dots, and the slowly
 * turning cloud of its 3D scene. All movement happens in the shader. Loaded late, by sparkle-scene.tsx.
 */

import { fitCanvas } from './sparkle-scene'

/** Pieces of text that dots can pass between: about twice what the home hero and the header have. */
const MAX_WORDS = 64

/** Milliseconds between two pictures: 30 a second, on fast screens too. */
const PICTURE = 1000 / 30

const VERTEX = `#version 300 es
in vec4 place;  // three random numbers for the position, one for the rhythm
in vec4 look;   // colour; 0 for a rising dot or 1 for a star of the cloud
uniform float time;
uniform float density;
uniform vec2 size;   // of the canvas; like all lengths here in CSS pixels
uniform vec2 shift;  // of the cloud, by pointer and scroll
uniform vec4 words[${MAX_WORDS}];  // left, top, right, bottom
uniform int wordCount;
out vec3 colour;
out float light;
out float star;

void main() {
  colour = look.rgb;
  star = look.a;
  vec2 at;
  float width;

  if (star < .5) {
    // Appears, rises 80 pixels, fades, and starts again somewhere else.
    float life = time / mix(2.5, 5.5, place.z) + place.w * 7.;
    float part = fract(life);
    at = fract(place.xy + floor(life) * vec2(.618, .755)) * size;
    at.y -= 20. + 80. * (1. - (1. - part) * (1. - part));
    light = sin(part * 3.1416);
    width = 13. * mix(.55, 1., light);
  } else {
    // A box of 10 units that turns once a minute, seen from 5 units away.
    vec3 p = (place.xyz - .5) * 10.;
    p.y += sin(time * .4 + place.w * 40.) * .35;
    float turn = time * .105;
    p.xz = mat2(cos(turn), -sin(turn), sin(turn), cos(turn)) * p.xz;
    float away = 5. - p.z;
    // Near stars shift more than far ones.
    at = size * .5 + (p.xy + shift) * .866 * size.y / max(away, .6);
    light = smoothstep(.6, 2., away) * (.3 + .45 * pow(.5 + .5 * sin(time * .8 + place.w * 60.), 2.));
    width = clamp(75. / max(away, .6), 5., 34.);
  }

  // Goes out before it touches a word, where it would take the contrast of the letters away.
  for (int i = 0; i < wordCount; i++) {
    float gap = length(max(max(words[i].xy - at, at - words[i].zw), 0.));
    light *= smoothstep(width * .5 + 1., width * .5 + 14., gap);
  }

  gl_Position = vec4(at.x / size.x * 2. - 1., 1. - at.y / size.y * 2., 0, 1);
  gl_PointSize = width * density;
}`

const FRAGMENT = `#version 300 es
precision mediump float;
in vec3 colour;
in float light;
in float star;
out vec4 pixel;

void main() {
  float r = length(gl_PointCoord - .5) * 2.;
  float disc = smoothstep(.3, .2, r) + .3 * pow(max(0., 1. - r), 2.);
  float spark = clamp(.06 / max(r, .01) - .06, 0., 1.);
  float strength = (star < .5 ? disc : spark) * light;
  pixel = vec4(colour * strength, strength);
}`

export interface Sparkles {
  play(): void
  pause(): void
  /** For good: gives the drawing context back. */
  stop(): void
}

/** Eight random or fixed numbers for each point, as the shader reads them. */
function makePoints(colours: string[]) {
  const phone = window.innerWidth < 768
  const dots = phone ? 28 : 50
  const count = dots + (phone ? 70 : 110)
  // From "rgb(0, 255, 136)" to numbers from 0 to 1.
  const [main, ...others] = colours.map((colour) =>
    (colour.match(/\d+/g) ?? []).slice(0, 3).map((part) => Number(part) / 255),
  )
  const points = Array.from({ length: count }, (_, i) => {
    const star = i >= dots
    // All dots and two stars in three have the main colour.
    const colour = (star && i % 3 === 0 ? others[i % others.length] : main) ?? [1, 1, 1]
    return [Math.random(), Math.random(), Math.random(), Math.random(), ...colour, star ? 1 : 0]
  })
  return { count, values: new Float32Array(points.flat()) }
}

/** Hands the shaders to the compiler, which works beside the page. */
function compile(gl: WebGL2RenderingContext) {
  const program = gl.createProgram()
  for (const [type, source] of [
    [gl.VERTEX_SHADER, VERTEX],
    [gl.FRAGMENT_SHADER, FRAGMENT],
  ] as const) {
    const shader = gl.createShader(type)
    if (!shader) continue
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    gl.attachShader(program, shader)
  }
  gl.linkProgram(program)
  return program
}

/** Fills the buffer for a compiled program. Null when the device refused it. */
function prepare(gl: WebGL2RenderingContext, program: WebGLProgram, points: Float32Array) {
  // Asked while the compiler still works, this would hold up the page until it is done.
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null
  gl.useProgram(program)

  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ARRAY_BUFFER, points, gl.STATIC_DRAW)
  for (const [name, offset] of [
    ['place', 0],
    ['look', 16],
  ] as const) {
    const attribute = gl.getAttribLocation(program, name)
    gl.enableVertexAttribArray(attribute)
    gl.vertexAttribPointer(attribute, 4, gl.FLOAT, false, 32, offset)
  }
  gl.enable(gl.BLEND)
  gl.blendFunc(gl.ONE, gl.ONE)

  const uniform = (name: string) => gl.getUniformLocation(program, name)
  return {
    time: uniform('time'),
    density: uniform('density'),
    size: uniform('size'),
    shift: uniform('shift'),
    words: uniform('words'),
    wordCount: uniform('wordCount'),
  }
}

/**
 * Draws on a canvas that already has its WebGL2 context, and marks it `data-drawn` while it shows a picture.
 * The first colour is the main one; all are written as `rgb()`. Null without a context; where the device
 * refuses the shaders, no picture ever comes.
 */
export function startSparkles(
  canvas: HTMLCanvasElement,
  colours: string[],
  playing: boolean,
): Sparkles | null {
  const gl = canvas.getContext('webgl2')
  if (!gl) return null
  const { count, values } = makePoints(colours)
  let uniforms: ReturnType<typeof prepare> = null

  const words = new Float32Array(MAX_WORDS * 4)
  const pointer = { now: 0, goal: 0 }
  const scroll = { now: window.scrollY, goal: window.scrollY }
  let found = 0
  let visible = false
  let compiling = 0
  let frame = 0
  let last = 0
  let due = 0
  let time = 20

  /**
   * Finds all words over the canvas, also those of the clear header, but not the copies that make the halo of
   * a title (`data-copy`). Not by `aria-hidden`: an open menu sets that on the whole page, which still shows
   * through the veil. Again for each picture; `redraw` does it while there are none. Scrolling while paused
   * makes no new picture, although the words of the sticky header then move over standing dots: the header is
   * nearly solid as soon as the page has moved.
   */
  const findWords = () => {
    const { left, top, right, bottom } = canvas.getBoundingClientRect()
    const texts = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
    const range = document.createRange()
    found = 0
    while (texts.nextNode()) {
      range.selectNodeContents(texts.currentNode)
      const box = range.getBoundingClientRect()
      const over = box.left < right && box.right > left && box.top < bottom && box.bottom > top
      if (!box.width || !over || texts.currentNode.parentElement?.closest('[data-copy]')) continue
      let place = [box.left - left, box.top - top, box.right - left, box.bottom - top]
      if (found === MAX_WORDS) {
        // The last box grows around all that is left: no dots there, rather than words with dots.
        const rest = words.subarray(--found * 4)
        place = place.map((side, i) =>
          i < 2 ? Math.min(side, rest[i] ?? side) : Math.max(side, rest[i] ?? side),
        )
      }
      words.set(place, found++ * 4)
    }
  }

  const draw = () => {
    if (!uniforms || gl.isContextLost()) return
    findWords()
    gl.uniform1i(uniforms.wordCount, found)
    gl.uniform4fv(uniforms.words, words)
    gl.uniform1f(uniforms.time, time)
    gl.uniform1f(uniforms.density, canvas.width / canvas.clientWidth)
    gl.uniform2f(uniforms.size, canvas.clientWidth, canvas.clientHeight)
    gl.uniform2f(uniforms.shift, pointer.now * 0.25, (-scroll.now / window.innerHeight) * 0.8)
    gl.viewport(0, 0, canvas.width, canvas.height)
    gl.clear(gl.COLOR_BUFFER_BIT)
    gl.drawArrays(gl.POINTS, 0, count)
    canvas.dataset.drawn = ''
  }

  const tick = (now: number) => {
    frame = requestAnimationFrame(tick)
    if (now < due) return
    due = Math.max(due + PICTURE, now)
    // A clock of its own, so that nothing jumps after a pause.
    const passed = Math.min(now - last, 100)
    last = now
    time += passed / 1000
    for (const move of [pointer, scroll]) move.now += (move.goal - move.now) * (1 - Math.exp(-passed / 150))
    draw()
  }
  // No frames come in a hidden tab, so that needs no code.
  const update = () => {
    cancelAnimationFrame(frame)
    if (uniforms && playing && visible) frame = requestAnimationFrame(tick)
  }

  /** While paused, one new picture when words may have moved onto a standing dot, and really have moved. */
  const redraw = () => {
    if (playing || !('drawn' in canvas.dataset)) return
    const before = words.slice(0, found * 4).join()
    findWords()
    if (words.slice(0, found * 4).join() !== before) draw()
  }
  // New text and new styles, anywhere: the words of the header lie over the canvas too.
  const content = new MutationObserver(redraw)
  content.observe(document, { subtree: true, childList: true, characterData: true })

  const start = () => {
    const program = compile(gl)
    const parallel = gl.getExtension('KHR_parallel_shader_compile')
    const check = () => {
      if (parallel && gl.getProgramParameter(program, parallel.COMPLETION_STATUS_KHR) === false) {
        compiling = window.setTimeout(check, 50)
        return
      }
      uniforms = prepare(gl, program, values)
      update()
    }
    // Without the extension nobody can ask whether the compiler is done; it nearly always is by then.
    compiling = window.setTimeout(check, parallel ? 50 : 300)
  }
  start()

  const size = new ResizeObserver(() => {
    // Also while paused.
    if (fitCanvas(canvas) && 'drawn' in canvas.dataset && canvas.width) draw()
  })
  size.observe(canvas)
  const view = new IntersectionObserver((entries) => {
    visible = entries.at(-1)?.isIntersecting ?? false
    update()
  })
  view.observe(canvas)

  const listeners = new AbortController()
  const { signal } = listeners
  window.addEventListener(
    'pointermove',
    (event) => (pointer.goal = event.clientX / window.innerWidth - 0.5),
    { signal },
  )
  window.addEventListener('scroll', () => (scroll.goal = window.scrollY), { signal, passive: true })
  document.fonts.addEventListener('loadingdone', redraw, { signal })
  // The parts of a hero that has just opened may still be on their way.
  document.addEventListener('animationend', redraw, { signal })
  canvas.addEventListener(
    'webglcontextlost',
    (event) => {
      // Asks the browser to bring it back.
      event.preventDefault()
      delete canvas.dataset.drawn
      uniforms = null
      clearTimeout(compiling)
      update()
    },
    { signal },
  )
  canvas.addEventListener('webglcontextrestored', start, { signal })

  const set = (next: boolean) => {
    playing = next
    update()
  }
  return {
    play: () => set(true),
    pause: () => set(false),
    stop() {
      set(false)
      clearTimeout(compiling)
      content.disconnect()
      size.disconnect()
      view.disconnect()
      listeners.abort()
      gl.getExtension('WEBGL_lose_context')?.loseContext()
    },
  }
}
