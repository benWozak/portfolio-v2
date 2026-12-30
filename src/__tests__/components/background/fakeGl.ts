export interface GlCall {
  name: string
  args: unknown[]
}

/**
 * A WebGL2 context that records every call. Constants are their own names,
 * create* returns a new object, everything compiles and links, and `onto`
 * lists the framebuffer (null for the canvas) behind each clear and draw.
 */
export function recordingGl() {
  const calls: GlCall[] = []
  const onto: { name: string; framebuffer: unknown }[] = []
  let framebuffer: unknown = null
  const gl = new Proxy(
    {},
    {
      get: (_target, key) => {
        const name = String(key)
        if (/^[A-Z0-9_]+$/.test(name)) return name
        return (...args: unknown[]) => {
          calls.push({ name, args })
          if (name === 'bindFramebuffer') framebuffer = args[1]
          if (name === 'clear' || name.startsWith('draw')) onto.push({ name, framebuffer })
          if (name === 'getProgramParameter') return args[1] === 'ACTIVE_UNIFORMS' ? 0 : true
          if (name.startsWith('create')) return { name }
          return name === 'getShaderParameter' ? true : null
        }
      },
    }
  ) as unknown as WebGL2RenderingContext
  return {
    gl,
    onto,
    calls,
    count: (name: string) => calls.filter((call) => call.name === name).length,
    /** Forget what was recorded so far. */
    reset() {
      calls.length = 0
      onto.length = 0
    },
  }
}
