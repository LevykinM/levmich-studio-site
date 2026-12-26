// Renders the bundled GLB (one texture, indexed meshes, and independent crumb nodes).
const vertexSource = [
  '#version 300 es',
  'layout(location=0) in vec3 position;',
  'layout(location=1) in vec3 normal;',
  'layout(location=2) in vec2 texcoord;',
  'uniform mat3 rotation;',
  'uniform vec3 offset;',
  'uniform vec2 scale;',
  'out vec2 uv;',
  'out vec3 surfaceNormal;',
  'void main() {',
  '  vec3 p = rotation * position + offset;',
  '  gl_Position = vec4(p.xy * scale, -.45 * p.z, 1.0 - .14 * p.z);',
  '  surfaceNormal = rotation * normal;',
  '  uv = texcoord;',
  '}',
].join('\n');

const fragmentSource = [
  '#version 300 es',
  'precision mediump float;',
  'uniform sampler2D atlas;',
  'in vec2 uv;',
  'in vec3 surfaceNormal;',
  'out vec4 color;',
  'void main() {',
  '  vec3 baked = texture(atlas, uv).rgb;',
  '  vec3 keyLight = normalize(vec3(-.25, .48, 1.0));',
  '  float diffuse = max(dot(normalize(surfaceNormal), keyLight), 0.0);',
  '  color = vec4(baked * (.77 + .26 * diffuse), 1.0);',
  '}',
].join('\n');

let cachedAsset;

async function readAsset(url, signal) {
  if (cachedAsset?.url === url) return cachedAsset;
  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error('Cookie model is unavailable');
  const bytes = await response.arrayBuffer();
  const header = new DataView(bytes);
  if (header.getUint32(0, true) !== 0x46546c67 || header.getUint32(4, true) !== 2) {
    throw new Error('Invalid cookie GLB');
  }
  const jsonLength = header.getUint32(12, true);
  const scene = JSON.parse(new TextDecoder().decode(new Uint8Array(bytes, 20, jsonLength)));
  const binaryOffset = 28 + jsonLength;
  const readView = index => {
    const view = scene.bufferViews[index];
    return new Uint8Array(bytes, binaryOffset + (view.byteOffset || 0), view.byteLength);
  };
  const readAccessor = index => {
    const accessor = scene.accessors[index];
    const data = readView(accessor.bufferView);
    return { data: data.subarray(accessor.byteOffset || 0), count: accessor.count };
  };
  const pieces = scene.scenes[scene.scene].nodes.map(index => {
    const node = scene.nodes[index];
    const mesh = scene.meshes[node.mesh].primitives[0];
    return {
      origin: node.translation,
      attributes: ['POSITION', 'NORMAL', 'TEXCOORD_0'].map(name => readAccessor(mesh.attributes[name]).data),
      indices: readAccessor(mesh.indices),
    };
  });
  const image = scene.images[0];
  const atlas = new Blob([readView(image.bufferView)], { type: image.mimeType });
  cachedAsset = { url, pieces, atlas };
  return cachedAsset;
}

function compile(gl, kind, source) {
  const shader = gl.createShader(kind);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (gl.getShaderParameter(shader, gl.COMPILE_STATUS)) return shader;
  gl.deleteShader(shader);
  throw new Error('Cookie shader could not compile');
}

function linkProgram(gl) {
  const vertex = compile(gl, gl.VERTEX_SHADER, vertexSource);
  const fragment = compile(gl, gl.FRAGMENT_SHADER, fragmentSource);
  const program = gl.createProgram();
  gl.attachShader(program, vertex);
  gl.attachShader(program, fragment);
  gl.linkProgram(program);
  gl.deleteShader(vertex);
  gl.deleteShader(fragment);
  if (gl.getProgramParameter(program, gl.LINK_STATUS)) return program;
  gl.deleteProgram(program);
  throw new Error('Cookie shaders could not link');
}

function rotate(matrix, pitch, yaw, roll) {
  const sx = Math.sin(pitch), cx = Math.cos(pitch);
  const sy = Math.sin(yaw), cy = Math.cos(yaw);
  const sz = Math.sin(roll), cz = Math.cos(roll);
  matrix[0] = cz * cy;
  matrix[1] = sz * cy;
  matrix[2] = -sy;
  matrix[3] = cz * sy * sx - sz * cx;
  matrix[4] = sz * sy * sx + cz * cx;
  matrix[5] = cy * sx;
  matrix[6] = cz * sy * cx + sz * sx;
  matrix[7] = sz * sy * cx - cz * sx;
  matrix[8] = cy * cx;
}

export async function mountCookieModel(host, url, pointerTarget, signal) {
  const canvas = document.createElement('canvas');
  canvas.className = 'cookie-art__canvas';
  canvas.setAttribute('aria-hidden', 'true');
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: true, powerPreference: 'low-power' });
  if (!gl) return null;

  const buffers = [];
  const arrays = [];
  const pointer = { x: 0, y: 0 };
  const hover = matchMedia('(hover: hover) and (pointer: fine)');
  const phaseStart = performance.now();
  let program;
  let texture;
  let request;
  let observer;
  let disposed = false;

  function aim(event) {
    if (!hover.matches || event.pointerType !== 'mouse') return;
    const rect = pointerTarget.getBoundingClientRect();
    pointer.x = (event.clientX - rect.left) / rect.width * 2 - 1;
    pointer.y = (event.clientY - rect.top) / rect.height * 2 - 1;
  }

  function reset() {
    pointer.x = 0;
    pointer.y = 0;
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    cancelAnimationFrame(request);
    observer?.disconnect();
    pointerTarget.removeEventListener('pointermove', aim);
    pointerTarget.removeEventListener('pointerleave', reset);
    canvas.removeEventListener('webglcontextlost', dispose);
    signal.removeEventListener('abort', dispose);
    for (const array of arrays) gl.deleteVertexArray(array);
    for (const buffer of buffers) gl.deleteBuffer(buffer);
    if (texture) gl.deleteTexture(texture);
    if (program) gl.deleteProgram(program);
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    canvas.remove();
  }

  function upload(target, data) {
    const buffer = gl.createBuffer();
    gl.bindBuffer(target, buffer);
    gl.bufferData(target, data, gl.STATIC_DRAW);
    buffers.push(buffer);
  }

  signal.addEventListener('abort', dispose, { once: true });
  try {
    signal.throwIfAborted();
    const asset = await readAsset(url, signal);
    const bitmap = await createImageBitmap(asset.atlas);
    try {
      signal.throwIfAborted();
      program = linkProgram(gl);
      gl.useProgram(program);
      texture = gl.createTexture();
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, bitmap);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.uniform1i(gl.getUniformLocation(program, 'atlas'), 0);
    } finally { bitmap.close(); }

    const pieces = asset.pieces.map(({ origin, attributes, indices }) => {
      const array = gl.createVertexArray();
      arrays.push(array);
      gl.bindVertexArray(array);
      attributes.forEach((data, location) => {
        upload(gl.ARRAY_BUFFER, data);
        gl.enableVertexAttribArray(location);
        gl.vertexAttribPointer(location, location === 2 ? 2 : 3, gl.FLOAT, false, 0, 0);
      });
      upload(gl.ELEMENT_ARRAY_BUFFER, indices.data);
      return { origin, count: indices.count, array, x: 0, y: 0 };
    });

    const rotation = gl.getUniformLocation(program, 'rotation');
    const offset = gl.getUniformLocation(program, 'offset');
    const scale = gl.getUniformLocation(program, 'scale');
    const matrix = new Float32Array(9);
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.CULL_FACE);
    gl.clearColor(0, 0, 0, 0);

    function resize() {
      const pixels = Math.min(window.devicePixelRatio || 1, 2);
      const width = Math.max(1, Math.round(host.clientWidth * pixels));
      const height = Math.max(1, Math.round(host.clientHeight * pixels));
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
        gl.viewport(0, 0, width, height);
      }
      gl.uniform2f(scale, .91 * Math.min(height / width, 1), .91 * Math.min(width / height, 1));
    }

    // Higher time constants let each crumb lag behind the cookie and the other crumbs.
    const responseTimes = [.13, .25, .39, .54];
    let last = phaseStart;
    function draw(now) {
      if (disposed || document.hidden) return;
      const seconds = (now - phaseStart) / 1000;
      const step = Math.min((now - last) / 1000, .05);
      last = now;
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

      for (const [index, piece] of pieces.entries()) {
        const inertia = 1 - Math.exp(-step / responseTimes[index]);
        piece.x += (pointer.x - piece.x) * inertia;
        piece.y += (pointer.y - piece.y) * inertia;
        const phase = seconds * (1.53 + .23 * index) + .96 * index;
        const drift = .022 + .004 * index;
        const yaw = piece.x * .296 + Math.sin(phase * .73) * (index ? .13 : .033);
        const pitch = piece.y * .296 + Math.sin(phase * .91) * (index ? .11 : .024);
        rotate(matrix, pitch, yaw, Math.sin(phase * .6) * (index ? .19 : .024));
        gl.uniformMatrix3fv(rotation, false, matrix);
        gl.uniform3f(offset,
          piece.origin[0] - .033 - .016 * index + Math.sin(phase * .83) * drift + piece.x * (.014 + index * .01),
          piece.origin[1] + Math.sin(phase) * drift - piece.y * (.013 + index * .012),
          piece.origin[2] + Math.sin(phase * .63) * drift);
        gl.bindVertexArray(piece.array);
        gl.drawElements(gl.TRIANGLES, piece.count, gl.UNSIGNED_SHORT, 0);
      }
      request = requestAnimationFrame(draw);
    }

    host.append(canvas);
    resize();
    draw(performance.now());
    canvas.setAttribute('data-ready', '');
    canvas.addEventListener('webglcontextlost', dispose, { once: true });
    pointerTarget.addEventListener('pointermove', aim);
    pointerTarget.addEventListener('pointerleave', reset);
    if ('ResizeObserver' in window) {
      observer = new ResizeObserver(resize);
      observer.observe(host);
    }
    return { dispose };
  } catch (error) {
    dispose();
    throw error;
  }
}
