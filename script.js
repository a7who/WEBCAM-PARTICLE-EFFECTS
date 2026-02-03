// Global variables
let video, particleCanvas, particleCtx, debugCanvas, debugCtx, personCanvas, personCtx;
let faceDetection, selfieSegmentation;
let particles = [];

// WebGL variables
let gl, shaderProgram;
let particleBuffer, particleData;
let textureAtlas, atlasCanvas, atlasCtx;
let charMap = {}; // Maps characters to texture coordinates
let asciiOverlayCanvas, asciiOverlayCtx; // Separate canvas for ASCII filter overlay
let previousHeadPosition = null;
let motionThreshold = 22;
let isBopping = false;
let motionHistory = [];
let frameCount = 0;
let lastFrameTime = Date.now();
let fps = 0;
let particlesBehind = true;
let showSegmentation = false;
let asciiMode = false;

// Performance optimization variables
let detectionFrameSkip = 0;
const DETECTION_INTERVAL = 2; // Run face detection every 2 frames
const MAX_PARTICLES = 300; // Limit total particles for performance
let lastAnimateTime = performance.now();

// Recording variables
let mediaRecorder = null;
let recordedChunks = [];
let isRecording = false;
let recordingStartTime = 0;
let recordingInterval = null;
let recordingRenderInterval = null;
let outputCanvas = null;
let outputCtx = null;
let lastRecordingFrameTime = 0;
let canvasStream = null;

// Recording settings
let recordingSettings = {
    resolution: '1080p',
    framerate: 60,
    bitrate: 50000000, // 50 Mbps
    format: 'auto' // auto, webm-vp9, webm-vp8, mp4-h265, mp4-h264
};

// Particle customization settings
let particleSettings = {
    sizeMultiplier: 1.0,
    durationMultiplier: 1.0,
    gravityMultiplier: 1.0,
    speedMultiplier: 1.0,
    spreadMultiplier: 1.0,
    particleCount: 8,
    useCustomColors: false,
    primaryColor: '#FFD700',
    secondaryColor: '#FF6347',
    asciiFontSize: 8,
    asciiDensity: 1.0
};

// Particle types
const particleTypes = {
    sparks: {
        colors: ['#FFD700', '#FFA500', '#FF6347', '#FF69B4', '#00CED1'],
        size: 25,
        speed: 4,
        lifetime: 150,
        shape: 'square'
    },
    hearts: {
        colors: ['#FF1493', '#FF69B4', '#FFB6C1', '#FFC0CB'],
        size: 40,
        speed: 3,
        lifetime: 180,
        shape: 'heart'
    },
    stars: {
        colors: ['#FFD700', '#FFFF00', '#FFA500', '#FFFFFF'],
        size: 35,
        speed: 3.5,
        lifetime: 160,
        shape: 'star'
    },
    bubbles: {
        colors: ['rgba(173, 216, 230, 0.7)', 'rgba(135, 206, 250, 0.7)', 'rgba(0, 191, 255, 0.7)'],
        size: 50,
        speed: 2.5,
        lifetime: 200,
        shape: 'bubble'
    },
    music: {
        colors: ['#FF6347', '#FFD700', '#00CED1', '#FF69B4', '#9370DB'],
        size: 45,
        speed: 3,
        lifetime: 170,
        shape: 'music'
    },
    confetti: {
        colors: ['#FF6347', '#FFD700', '#00CED1', '#FF69B4', '#7FFF00', '#FF1493', '#00FF7F'],
        size: 30,
        speed: 4.5,
        lifetime: 160,
        shape: 'rectangle'
    },
    rainbow: {
        colors: ['#FF0000', '#FF7F00', '#FFFF00', '#00FF00', '#0000FF', '#4B0082', '#9400D3'],
        size: 40,
        speed: 4,
        lifetime: 170,
        shape: 'circle'
    },
    custom: {
        colors: ['#FFFFFF'],
        size: 50,
        speed: 3,
        lifetime: 180,
        shape: 'custom'
    }
};

let currentParticleType = 'sparks';
let customImages = [];
let customImagesLoaded = false;

// Particle class
class Particle {
    constructor(x, y, type) {
        this.x = x;
        this.y = y;
        const config = particleTypes[type];

        // Random angle for spread
        const angle = Math.random() * Math.PI * 2;
        const speed = (config.speed + Math.random() * 2) * particleSettings.speedMultiplier;

        // More spread out and expressive
        const spreadFactor = particleSettings.spreadMultiplier;
        this.vx = Math.cos(angle) * speed * (2 + Math.random() * 1.5) * spreadFactor;
        this.vy = Math.sin(angle) * speed * (2 + Math.random() * 1.5) * spreadFactor - 2;

        // Color selection
        if (particleSettings.useCustomColors) {
            this.color = Math.random() > 0.5 ? particleSettings.primaryColor : particleSettings.secondaryColor;
        } else {
            this.color = config.colors[Math.floor(Math.random() * config.colors.length)];
        }

        this.size = (config.size + Math.random() * 15) * particleSettings.sizeMultiplier;
        this.lifetime = config.lifetime * particleSettings.durationMultiplier;
        this.age = 0;
        this.shape = config.shape;
        this.rotation = Math.random() * Math.PI * 2;
        this.rotationSpeed = (Math.random() - 0.5) * 0.2;

        // For musical notes
        if (type === 'music') {
            this.noteType = Math.floor(Math.random() * 3); // Different note types
        }

        // For custom images
        if (type === 'custom' && customImages.length > 0) {
            this.customImageIndex = Math.floor(Math.random() * customImages.length);
        }
    }

    update(deltaTime = 1) {
        this.x += this.vx * deltaTime;
        this.y += this.vy * deltaTime;
        this.vy += 0.12 * particleSettings.gravityMultiplier * deltaTime; // Gravity with multiplier
        this.vx *= 0.99; // Air resistance (reduced for more movement)
        this.age++;
        this.rotation += this.rotationSpeed * deltaTime;

        return this.age < this.lifetime;
    }

    draw(ctx) {
        // This method is now just for compatibility - actual drawing is done in batch
    }

    // Get character for this particle
    getChar() {
        const asciiSets = {
            sparks: ['*', '+', 'x', '✦', '✧', '★', '☆'],
            hearts: ['♥', '❤', '♡', '❥', '💕'],
            stars: ['★', '☆', '✦', '✧', '✯', '✰', '✵'],
            bubbles: ['○', '◯', '⊙', '◎', '●', '◉'],
            music: ['♪', '♫', '♬', '♩', '♭', '♮', '♯'],
            confetti: ['▪', '▫', '■', '□', '▬', '▲', '△'],
            rainbow: ['◆', '◇', '◈', '◊', '◘', '◙'],
            custom: ['#', '@', '$', '%', '&']
        };
        const chars = asciiSets[currentParticleType] || asciiSets.sparks;
        return chars[Math.floor(Math.abs(this.rotation * 10)) % chars.length];
    }

    drawHeart(ctx) {
        ctx.fillStyle = this.color;
        ctx.beginPath();
        const size = this.size / 2;
        ctx.moveTo(0, size / 4);
        ctx.bezierCurveTo(-size, -size / 2, -size, -size, 0, -size / 4);
        ctx.bezierCurveTo(size, -size, size, -size / 2, 0, size / 4);
        ctx.fill();

        // Glow
        ctx.shadowBlur = 10;
        ctx.shadowColor = this.color;
        ctx.fill();
    }

    drawStar(ctx, spikes) {
        ctx.fillStyle = this.color;
        ctx.beginPath();
        const outerRadius = this.size / 2;
        const innerRadius = outerRadius / 2;

        for (let i = 0; i < spikes * 2; i++) {
            const radius = i % 2 === 0 ? outerRadius : innerRadius;
            const angle = (i * Math.PI) / spikes;
            const x = Math.cos(angle) * radius;
            const y = Math.sin(angle) * radius;

            if (i === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
        }

        ctx.closePath();
        ctx.fill();

        // Glow
        ctx.shadowBlur = 15;
        ctx.shadowColor = '#FFFFFF';
        ctx.fill();
    }

    drawMusicNote(ctx) {
        ctx.fillStyle = this.color;
        ctx.strokeStyle = this.color;
        ctx.lineWidth = 2;

        const size = this.size / 2;

        if (this.noteType === 0) {
            // Eighth note
            ctx.beginPath();
            ctx.arc(0, size / 2, size / 2, 0, Math.PI * 2);
            ctx.fill();
            ctx.beginPath();
            ctx.moveTo(size / 2, size / 2);
            ctx.lineTo(size / 2, -size * 1.5);
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(size / 2, -size * 1.5);
            ctx.bezierCurveTo(size * 1.5, -size * 1.5, size * 1.5, -size, size / 2, -size);
            ctx.stroke();
        } else if (this.noteType === 1) {
            // Quarter note
            ctx.beginPath();
            ctx.arc(0, size / 2, size / 2, 0, Math.PI * 2);
            ctx.fill();
            ctx.beginPath();
            ctx.moveTo(size / 2, size / 2);
            ctx.lineTo(size / 2, -size * 1.5);
            ctx.stroke();
        } else {
            // Beamed notes
            ctx.beginPath();
            ctx.arc(-size / 2, size / 2, size / 3, 0, Math.PI * 2);
            ctx.fill();
            ctx.beginPath();
            ctx.arc(size / 2, size / 2, size / 3, 0, Math.PI * 2);
            ctx.fill();
            ctx.beginPath();
            ctx.moveTo(-size / 3, size / 2);
            ctx.lineTo(-size / 3, -size);
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(size / 3, size / 2);
            ctx.lineTo(size / 3, -size);
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(-size / 3, -size);
            ctx.lineTo(size / 3, -size);
            ctx.stroke();
        }

        // Glow
        ctx.shadowBlur = 10;
        ctx.shadowColor = this.color;
    }
}

// WebGL Initialization
function initWebGL() {
    gl = particleCanvas.getContext('webgl2', { alpha: true, premultipliedAlpha: false });
    if (!gl) {
        console.error('WebGL2 not supported, falling back to WebGL1');
        gl = particleCanvas.getContext('webgl', { alpha: true, premultipliedAlpha: false });
    }
    if (!gl) {
        alert('WebGL not supported!');
        return;
    }

    // Enable blending for transparency
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

    // Create shaders
    const vertexShaderSource = `
        attribute vec2 a_position;
        attribute vec2 a_vertexOffset;
        attribute vec2 a_texCoord;
        attribute vec4 a_color;
        attribute float a_alpha;
        attribute float a_size;
        attribute float a_rotation;
        
        uniform vec2 u_resolution;
        
        varying vec2 v_texCoord;
        varying vec4 v_color;
        varying float v_alpha;
        
        void main() {
            // Rotate the vertex offset
            float c = cos(a_rotation);
            float s = sin(a_rotation);
            vec2 rotated = vec2(
                a_vertexOffset.x * c - a_vertexOffset.y * s,
                a_vertexOffset.x * s + a_vertexOffset.y * c
            );
            
            // Scale by size
            vec2 scaled = rotated * a_size;
            
            // Add position
            vec2 position = a_position + scaled;
            
            // Convert to clip space
            vec2 clipSpace = (position / u_resolution) * 2.0 - 1.0;
            clipSpace.y = -clipSpace.y;
            
            gl_Position = vec4(clipSpace, 0, 1);
            v_texCoord = a_texCoord;
            v_color = a_color;
            v_alpha = a_alpha;
        }
    `;

    const fragmentShaderSource = `
        precision mediump float;
        
        uniform sampler2D u_texture;
        
        varying vec2 v_texCoord;
        varying vec4 v_color;
        varying float v_alpha;
        
        void main() {
            vec4 texColor = texture2D(u_texture, v_texCoord);
            
            // Tint the white texture with particle color
            vec3 finalColor = texColor.rgb * v_color.rgb;
            float finalAlpha = texColor.a * v_alpha * v_color.a;
            
            gl_FragColor = vec4(finalColor, finalAlpha);
        }
    `;

    // Compile shaders
    const vertexShader = createShader(gl, gl.VERTEX_SHADER, vertexShaderSource);
    const fragmentShader = createShader(gl, gl.FRAGMENT_SHADER, fragmentShaderSource);

    // Create program
    shaderProgram = createProgram(gl, vertexShader, fragmentShader);

    // Create texture atlas for ASCII characters
    createTextureAtlas();

    // Create particle buffer
    particleBuffer = gl.createBuffer();
    particleData = new Float32Array(MAX_PARTICLES * 6 * 13); // 6 vertices per particle, 13 floats per vertex

    console.log('WebGL initialized successfully');
}

function createShader(gl, type, source) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);

    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        console.error('Shader compile error:', gl.getShaderInfoLog(shader));
        gl.deleteShader(shader);
        return null;
    }

    return shader;
}

function createProgram(gl, vertexShader, fragmentShader) {
    const program = gl.createProgram();
    gl.attachShader(program, vertexShader);
    gl.attachShader(program, fragmentShader);
    gl.linkProgram(program);

    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        console.error('Program link error:', gl.getProgramInfoLog(program));
        return null;
    }

    return program;
}

function createTextureAtlas() {
    // Create canvas for texture atlas
    atlasCanvas = document.createElement('canvas');
    atlasCanvas.width = 1024;
    atlasCanvas.height = 1024;
    atlasCtx = atlasCanvas.getContext('2d');

    // Clear with transparent background
    atlasCtx.clearRect(0, 0, atlasCanvas.width, atlasCanvas.height);

    // All unique characters across all particle types
    const allChars = [
        '*', '+', 'x', '✦', '✧', '★', '☆',
        '♥', '❤', '♡', '❥', '💕',
        '○', '◯', '⊙', '◎', '●', '◉',
        '♪', '♫', '♬', '♩', '♭', '♮', '♯',
        '▪', '▫', '■', '□', '▬', '▲', '△',
        '◆', '◇', '◈', '◊', '◘', '◙',
        '#', '@', '$', '%', '&'
    ];

    // Remove duplicates
    const uniqueChars = [...new Set(allChars)];

    // Render each character to atlas
    const charSize = 128;
    const charsPerRow = Math.floor(atlasCanvas.width / charSize);

    atlasCtx.font = 'bold 96px monospace';
    atlasCtx.textAlign = 'center';
    atlasCtx.textBaseline = 'middle';
    atlasCtx.fillStyle = 'white';

    // Add strong glow effect to match original
    atlasCtx.shadowBlur = 30;
    atlasCtx.shadowColor = 'white';

    uniqueChars.forEach((char, i) => {
        const col = i % charsPerRow;
        const row = Math.floor(i / charsPerRow);
        const x = col * charSize + charSize / 2;
        const y = row * charSize + charSize / 2;

        atlasCtx.fillText(char, x, y);

        // Store texture coordinates (normalized 0-1)
        charMap[char] = {
            x: (col * charSize) / atlasCanvas.width,
            y: (row * charSize) / atlasCanvas.height,
            width: charSize / atlasCanvas.width,
            height: charSize / atlasCanvas.height
        };
    });

    // Reset shadow
    atlasCtx.shadowBlur = 0;

    // Create WebGL texture from atlas
    textureAtlas = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, textureAtlas);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, atlasCanvas);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

    console.log('Texture atlas created with', uniqueChars.length, 'characters');
}

function drawParticlesBatch() {
    if (particles.length === 0) return;

    gl.useProgram(shaderProgram);

    // Set uniforms
    const resolutionLocation = gl.getUniformLocation(shaderProgram, 'u_resolution');
    gl.uniform2f(resolutionLocation, particleCanvas.width, particleCanvas.height);

    const textureLocation = gl.getUniformLocation(shaderProgram, 'u_texture');
    gl.uniform1i(textureLocation, 0);

    // Bind texture
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, textureAtlas);

    // Build vertex data for all particles
    let dataIndex = 0;
    particles.forEach(particle => {
        const char = particle.getChar();
        const texCoords = charMap[char];
        if (!texCoords) return;

        const alpha = 1 - (particle.age / particle.lifetime);

        // Parse color (handle both hex and rgba)
        let r = 1, g = 1, b = 1, a = 1;
        if (particle.color.startsWith('#')) {
            const hex = particle.color.slice(1);
            r = parseInt(hex.substr(0, 2), 16) / 255;
            g = parseInt(hex.substr(2, 2), 16) / 255;
            b = parseInt(hex.substr(4, 2), 16) / 255;
        } else if (particle.color.startsWith('rgba')) {
            const values = particle.color.match(/[\d.]+/g);
            r = parseFloat(values[0]) / 255;
            g = parseFloat(values[1]) / 255;
            b = parseFloat(values[2]) / 255;
            a = parseFloat(values[3]);
        }

        // Create quad (2 triangles = 6 vertices)
        // Each vertex: x, y, offsetX, offsetY, texX, texY, r, g, b, a, alpha, size, rotation
        const halfSize = particle.size / 2;

        // Vertex positions (offsets from center) and corresponding texture coords
        const quadData = [
            // Triangle 1
            { offset: [-1, -1], tex: [texCoords.x, texCoords.y] },
            { offset: [1, -1], tex: [texCoords.x + texCoords.width, texCoords.y] },
            { offset: [1, 1], tex: [texCoords.x + texCoords.width, texCoords.y + texCoords.height] },
            // Triangle 2
            { offset: [-1, -1], tex: [texCoords.x, texCoords.y] },
            { offset: [1, 1], tex: [texCoords.x + texCoords.width, texCoords.y + texCoords.height] },
            { offset: [-1, 1], tex: [texCoords.x, texCoords.y + texCoords.height] }
        ];

        quadData.forEach(vertex => {
            particleData[dataIndex++] = particle.x; // position x
            particleData[dataIndex++] = particle.y; // position y
            particleData[dataIndex++] = vertex.offset[0]; // vertex offset x
            particleData[dataIndex++] = vertex.offset[1]; // vertex offset y
            particleData[dataIndex++] = vertex.tex[0]; // texture coord x
            particleData[dataIndex++] = vertex.tex[1]; // texture coord y
            particleData[dataIndex++] = r; // color r
            particleData[dataIndex++] = g; // color g
            particleData[dataIndex++] = b; // color b
            particleData[dataIndex++] = a; // color a
            particleData[dataIndex++] = alpha; // particle alpha
            particleData[dataIndex++] = halfSize; // size
            particleData[dataIndex++] = particle.rotation; // rotation
        });
    });

    // Upload data to GPU
    gl.bindBuffer(gl.ARRAY_BUFFER, particleBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, particleData.subarray(0, dataIndex), gl.DYNAMIC_DRAW);

    // Setup attributes
    const stride = 13 * 4; // 13 floats per vertex, 4 bytes per float

    const positionLoc = gl.getAttribLocation(shaderProgram, 'a_position');
    gl.enableVertexAttribArray(positionLoc);
    gl.vertexAttribPointer(positionLoc, 2, gl.FLOAT, false, stride, 0);

    const vertexOffsetLoc = gl.getAttribLocation(shaderProgram, 'a_vertexOffset');
    gl.enableVertexAttribArray(vertexOffsetLoc);
    gl.vertexAttribPointer(vertexOffsetLoc, 2, gl.FLOAT, false, stride, 2 * 4);

    const texCoordLoc = gl.getAttribLocation(shaderProgram, 'a_texCoord');
    gl.enableVertexAttribArray(texCoordLoc);
    gl.vertexAttribPointer(texCoordLoc, 2, gl.FLOAT, false, stride, 4 * 4);

    const colorLoc = gl.getAttribLocation(shaderProgram, 'a_color');
    gl.enableVertexAttribArray(colorLoc);
    gl.vertexAttribPointer(colorLoc, 4, gl.FLOAT, false, stride, 6 * 4);

    const alphaLoc = gl.getAttribLocation(shaderProgram, 'a_alpha');
    gl.enableVertexAttribArray(alphaLoc);
    gl.vertexAttribPointer(alphaLoc, 1, gl.FLOAT, false, stride, 10 * 4);

    const sizeLoc = gl.getAttribLocation(shaderProgram, 'a_size');
    gl.enableVertexAttribArray(sizeLoc);
    gl.vertexAttribPointer(sizeLoc, 1, gl.FLOAT, false, stride, 11 * 4);

    const rotationLoc = gl.getAttribLocation(shaderProgram, 'a_rotation');
    gl.enableVertexAttribArray(rotationLoc);
    gl.vertexAttribPointer(rotationLoc, 1, gl.FLOAT, false, stride, 12 * 4);

    // Draw all particles in one call
    gl.drawArrays(gl.TRIANGLES, 0, particles.length * 6);
}

// Initialize
async function init() {
    video = document.getElementById('webcam');
    particleCanvas = document.getElementById('particleCanvas');
    personCanvas = document.getElementById('personCanvas');
    personCtx = personCanvas.getContext('2d');
    debugCanvas = document.getElementById('debugCanvas');
    debugCtx = debugCanvas.getContext('2d');

    // Create ASCII overlay canvas (for ASCII filter)
    asciiOverlayCanvas = document.createElement('canvas');
    asciiOverlayCtx = asciiOverlayCanvas.getContext('2d');
    asciiOverlayCanvas.style.position = 'absolute';
    asciiOverlayCanvas.style.top = '0';
    asciiOverlayCanvas.style.left = '0';
    asciiOverlayCanvas.style.pointerEvents = 'none';
    particleCanvas.parentElement.appendChild(asciiOverlayCanvas);

    // Setup webcam
    try {
        const stream = await navigator.mediaDevices.getUserMedia({
            video: {
                width: { ideal: 1920 },
                height: { ideal: 1080 },
                frameRate: { ideal: 60 }
            }
        });
        video.srcObject = stream;

        // Wait for video to be ready
        await new Promise((resolve) => {
            video.onloadedmetadata = () => {
                video.play();
                resolve();
            };
        });

        // Set canvas sizes to match video
        particleCanvas.width = video.videoWidth;
        particleCanvas.height = video.videoHeight;
        personCanvas.width = video.videoWidth;
        personCanvas.height = video.videoHeight;
        debugCanvas.width = video.videoWidth;
        debugCanvas.height = video.videoHeight;
        asciiOverlayCanvas.width = video.videoWidth;
        asciiOverlayCanvas.height = video.videoHeight;

        console.log('Canvas initialized:', particleCanvas.width, 'x', particleCanvas.height);

        // Initialize WebGL for particles
        initWebGL();

        // Get webcam device info
        const videoTrack = stream.getVideoTracks()[0];
        const settings = videoTrack.getSettings();
        const deviceLabel = videoTrack.label || 'Unknown Device';

        // Update viewport status with webcam info
        const statusElement = document.getElementById('viewportStatus');
        statusElement.innerHTML = `${deviceLabel}<br>${settings.width}x${settings.height} @ ${settings.frameRate}fps`;

        // Start face detection and segmentation
        initFaceDetection();
        initSelfieSegmentation();

    } catch (err) {
        console.error('Error accessing webcam:', err);
        alert('Please allow webcam access to use this application.');
    }

    // Particle type selector
    document.getElementById('particleType').addEventListener('change', (e) => {
        currentParticleType = e.target.value;

        // Show/hide custom upload section
        const customUpload = document.getElementById('customUpload');
        if (e.target.value === 'custom') {
            customUpload.style.display = 'block';
        } else {
            customUpload.style.display = 'none';
        }
    });

    // Setup image upload
    setupImageUpload();

    // Setup sliders
    setupSliders();
}

// Initialize face detection
async function initFaceDetection() {
    faceDetection = new FaceDetection({
        locateFile: (file) => {
            return `https://cdn.jsdelivr.net/npm/@mediapipe/face_detection/${file}`;
        }
    });

    faceDetection.setOptions({
        model: 'short',
        minDetectionConfidence: 0.5
    });

    faceDetection.onResults(onResults);

    const camera = new Camera(video, {
        onFrame: async () => {
            await faceDetection.send({ image: video });
        },
        width: 1280,
        height: 720
    });

    camera.start();
    animate();
}

// Initialize selfie segmentation
async function initSelfieSegmentation() {
    console.log('Initializing selfie segmentation...');
    selfieSegmentation = new SelfieSegmentation({
        locateFile: (file) => {
            return `https://cdn.jsdelivr.net/npm/@mediapipe/selfie_segmentation/${file}`;
        }
    });

    selfieSegmentation.setOptions({
        modelSelection: 1, // 0 = general, 1 = landscape (better for upper body)
        selfieMode: false
    });

    selfieSegmentation.onResults(onSegmentationResults);
    console.log('Selfie segmentation initialized');

    // Send video frames to segmentation
    const processSegmentation = async () => {
        if (video.readyState === video.HAVE_ENOUGH_DATA) {
            await selfieSegmentation.send({ image: video });
        }
        requestAnimationFrame(processSegmentation);
    };
    processSegmentation();
}

// Process segmentation results
function onSegmentationResults(results) {
    if (!results.segmentationMask) {
        console.log('No segmentation mask');
        // If no mask, clear person canvas to show video underneath
        personCtx.clearRect(0, 0, personCanvas.width, personCanvas.height);
        return;
    }

    // Debug mode: show segmentation mask
    if (showSegmentation) {
        personCtx.clearRect(0, 0, personCanvas.width, personCanvas.height);
        personCtx.save();
        personCtx.scale(-1, 1);
        personCtx.translate(-personCanvas.width, 0);

        // Draw the mask with a color overlay
        personCtx.globalCompositeOperation = 'source-over';
        personCtx.drawImage(results.segmentationMask, 0, 0, personCanvas.width, personCanvas.height);

        // Add a colored tint to make it more visible
        personCtx.globalCompositeOperation = 'source-in';
        personCtx.fillStyle = 'rgba(0, 255, 0, 0.5)';
        personCtx.fillRect(0, 0, personCanvas.width, personCanvas.height);

        personCtx.restore();
        return;
    }

    if (!particlesBehind) {
        // If particles in front mode, clear person canvas to show video
        personCtx.clearRect(0, 0, personCanvas.width, personCanvas.height);
        return;
    }

    // Clear person canvas
    personCtx.clearRect(0, 0, personCanvas.width, personCanvas.height);

    // Save context state
    personCtx.save();

    // Mirror the canvas
    personCtx.scale(-1, 1);
    personCtx.translate(-personCanvas.width, 0);

    // Draw the segmentation mask
    personCtx.globalCompositeOperation = 'copy';
    personCtx.drawImage(results.segmentationMask, 0, 0, personCanvas.width, personCanvas.height);

    // Use the mask to draw only the person
    personCtx.globalCompositeOperation = 'source-in';
    personCtx.drawImage(video, 0, 0, personCanvas.width, personCanvas.height);

    // Restore context
    personCtx.restore();
}

// Process face detection results
function onResults(results) {
    // Clear debug canvas
    debugCtx.clearRect(0, 0, debugCanvas.width, debugCanvas.height);

    // Update debug info
    const faceDetected = results.detections && results.detections.length > 0;
    document.getElementById('faceDetected').textContent = faceDetected ? 'Yes' : 'No';
    document.getElementById('faceDetected').style.color = faceDetected ? '#7FFF00' : '#FF6347';

    if (faceDetected) {
        const detection = results.detections[0];
        const bbox = detection.boundingBox;

        // Calculate head center
        const headX = (bbox.xCenter * debugCanvas.width);
        const headY = (bbox.yCenter * debugCanvas.height);

        // Mirror X coordinate to match the mirrored video display
        const displayX = debugCanvas.width - headX;

        // Update debug info
        document.getElementById('headPosition').textContent = `${Math.round(displayX)}, ${Math.round(headY)}`;

        // Draw debug visualization
        debugCtx.strokeStyle = '#00FF00';
        debugCtx.lineWidth = 3;
        debugCtx.strokeRect(
            debugCanvas.width - (bbox.xCenter + bbox.width / 2) * debugCanvas.width,
            (bbox.yCenter - bbox.height / 2) * debugCanvas.height,
            bbox.width * debugCanvas.width,
            bbox.height * debugCanvas.height
        );

        // Draw center point
        debugCtx.fillStyle = '#FF00FF';
        debugCtx.beginPath();
        debugCtx.arc(displayX, headY, 10, 0, Math.PI * 2);
        debugCtx.fill();

        // Calculate motion
        if (previousHeadPosition) {
            const dx = headX - previousHeadPosition.x;
            const dy = headY - previousHeadPosition.y;
            const motion = Math.sqrt(dx * dx + dy * dy);

            // Track motion history for better bop detection
            motionHistory.push(motion);
            if (motionHistory.length > 5) {
                motionHistory.shift();
            }

            // Calculate average motion to filter out noise
            const avgMotion = motionHistory.reduce((a, b) => a + b, 0) / motionHistory.length;

            document.getElementById('motionLevel').textContent = motion.toFixed(2);

            // Detect bopping - balance between responsiveness and filtering noise
            const isStrongMotion = motion > motionThreshold || (avgMotion > motionThreshold * 0.7 && motion > motionThreshold * 0.5);

            if (isStrongMotion) {
                isBopping = true;
                document.getElementById('bopping').textContent = 'Yes';
                document.getElementById('bopping').style.color = '#7FFF00';

                // Create particles only if under the limit
                if (particles.length < MAX_PARTICLES) {
                    const particlesToCreate = Math.min(particleSettings.particleCount, MAX_PARTICLES - particles.length);
                    for (let i = 0; i < particlesToCreate; i++) {
                        particles.push(new Particle(displayX, headY, currentParticleType));
                    }
                }
            } else {
                isBopping = false;
                document.getElementById('bopping').textContent = 'No';
                document.getElementById('bopping').style.color = '#FF6347';
            }
        }

        previousHeadPosition = { x: headX, y: headY };
    } else {
        document.getElementById('headPosition').textContent = 'N/A';
        document.getElementById('motionLevel').textContent = '0';
        document.getElementById('bopping').textContent = 'No';
        document.getElementById('bopping').style.color = '#FF6347';
        previousHeadPosition = null;
    }
}

// Animation loop
function animate() {
    // Calculate delta time for smooth physics
    const currentTime = performance.now();
    const deltaTime = Math.min((currentTime - lastAnimateTime) / 16.67, 2); // Normalize to 60fps, cap at 2x
    lastAnimateTime = currentTime;

    // Calculate FPS
    frameCount++;
    const now = Date.now();
    if (now - lastFrameTime >= 1000) {
        fps = frameCount;
        frameCount = 0;
        lastFrameTime = now;
        document.getElementById('fps').textContent = fps;
    }

    // Clear particle canvas
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);

    // Update particles with delta time
    particles = particles.filter(particle => particle.update(deltaTime));

    // Batch render all particles with WebGL
    if (particles.length > 0) {
        drawParticlesBatch();
    }

    // Apply ASCII filter if enabled
    if (asciiMode) {
        applyASCIIFilter();
        asciiOverlayCanvas.style.display = 'block';
    } else {
        asciiOverlayCanvas.style.display = 'none';
    }

    // Update particle count
    document.getElementById('particleCount').textContent = particles.length;

    requestAnimationFrame(animate);
}

// ASCII Art Filter - converts rendered particles to density-based ASCII
function applyASCIIFilter() {
    const charSet = ' .:-=+*#%@$';
    const fontSize = particleSettings.asciiFontSize;
    const charWidth = (fontSize * 0.6) / particleSettings.asciiDensity;
    const charHeight = fontSize / particleSettings.asciiDensity;

    // Read WebGL canvas pixels
    const pixels = new Uint8Array(particleCanvas.width * particleCanvas.height * 4);
    gl.readPixels(0, 0, particleCanvas.width, particleCanvas.height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);

    // Convert to Uint32Array for faster access
    const data = new Uint32Array(pixels.buffer);

    // Clear WebGL canvas to hide original particles (ASCII replaces them)
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);

    // Clear ASCII overlay and render ASCII art
    asciiOverlayCtx.clearRect(0, 0, asciiOverlayCanvas.width, asciiOverlayCanvas.height);

    // Set up text rendering on overlay
    asciiOverlayCtx.font = `${fontSize}px monospace`;
    asciiOverlayCtx.textAlign = 'left';
    asciiOverlayCtx.textBaseline = 'top';
    asciiOverlayCtx.shadowBlur = 3;

    const width = particleCanvas.width;
    const charSetLen = charSet.length - 1;

    // Sample and convert to ASCII
    for (let y = 0; y < particleCanvas.height; y += charHeight) {
        const rowOffset = Math.floor(y) * width;
        for (let x = 0; x < particleCanvas.width; x += charWidth) {
            // Sample pixel at this position (RGBA as single 32-bit value)
            const pixel = data[rowOffset + Math.floor(x)];
            const a = (pixel >> 24) & 0xff;

            // Skip if transparent
            if (a < 10) continue;

            const r = pixel & 0xff;
            const g = (pixel >> 8) & 0xff;
            const b = (pixel >> 16) & 0xff;

            // Calculate brightness (0-255)
            const brightness = (r + g + b) / 3;

            // Map brightness to character
            const charIndex = Math.floor((brightness / 255) * charSetLen);
            const char = charSet[charIndex];

            // Draw character with original color
            asciiOverlayCtx.fillStyle = `rgba(${r},${g},${b},${a / 255})`;
            asciiOverlayCtx.shadowColor = `rgb(${r},${g},${b})`;
            asciiOverlayCtx.fillText(char, x, y);
        }
    }

    // Reset shadow
    asciiOverlayCtx.shadowBlur = 0;
}

// Setup image upload
function setupImageUpload() {
    const imageUpload = document.getElementById('imageUpload');
    const uploadedImagesDiv = document.getElementById('uploadedImages');

    imageUpload.addEventListener('change', (e) => {
        const files = Array.from(e.target.files);

        // Limit to 5 images
        if (files.length > 5) {
            alert('Maximum 5 images allowed. Only the first 5 will be used.');
            files.length = 5;
        }

        // Clear previous images
        customImages = [];
        uploadedImagesDiv.innerHTML = '';
        customImagesLoaded = false;

        let loadedCount = 0;

        files.forEach((file, index) => {
            // Validate PNG
            if (!file.type.includes('png')) {
                alert(`File ${file.name} is not a PNG. Skipping.`);
                return;
            }

            const reader = new FileReader();
            reader.onload = (event) => {
                const img = new Image();
                img.onload = () => {
                    customImages.push(img);
                    loadedCount++;

                    // Create preview
                    const preview = document.createElement('div');
                    preview.className = 'image-preview';
                    preview.innerHTML = `
                        <img src="${event.target.result}" alt="Custom ${index + 1}">
                        <span>${file.name}</span>
                    `;
                    uploadedImagesDiv.appendChild(preview);

                    if (loadedCount === files.length) {
                        customImagesLoaded = true;
                        console.log(`Loaded ${customImages.length} custom images`);
                    }
                };
                img.src = event.target.result;
            };
            reader.readAsDataURL(file);
        });
    });
}

// Setup sliders
function setupSliders() {
    const sizeSlider = document.getElementById('sizeSlider');
    const durationSlider = document.getElementById('durationSlider');
    const gravitySlider = document.getElementById('gravitySlider');
    const speedSlider = document.getElementById('speedSlider');
    const spreadSlider = document.getElementById('spreadSlider');
    const countSlider = document.getElementById('countSlider');

    sizeSlider.addEventListener('input', (e) => {
        particleSettings.sizeMultiplier = parseFloat(e.target.value);
        document.getElementById('sizeValue').textContent = e.target.value + 'x';
    });

    durationSlider.addEventListener('input', (e) => {
        particleSettings.durationMultiplier = parseFloat(e.target.value);
        document.getElementById('durationValue').textContent = e.target.value + 'x';
    });

    gravitySlider.addEventListener('input', (e) => {
        particleSettings.gravityMultiplier = parseFloat(e.target.value);
        document.getElementById('gravityValue').textContent = e.target.value + 'x';
    });

    speedSlider.addEventListener('input', (e) => {
        particleSettings.speedMultiplier = parseFloat(e.target.value);
        document.getElementById('speedValue').textContent = e.target.value + 'x';
    });

    spreadSlider.addEventListener('input', (e) => {
        particleSettings.spreadMultiplier = parseFloat(e.target.value);
        document.getElementById('spreadValue').textContent = e.target.value + 'x';
    });

    countSlider.addEventListener('input', (e) => {
        particleSettings.particleCount = parseInt(e.target.value);
        document.getElementById('countValue').textContent = e.target.value;
    });

    // Sensitivity slider
    const sensitivitySlider = document.getElementById('sensitivitySlider');
    sensitivitySlider.addEventListener('input', (e) => {
        const sensitivity = parseFloat(e.target.value);
        // Lower sensitivity = higher threshold (less sensitive)
        // Higher sensitivity = lower threshold (more sensitive)
        motionThreshold = 22 / sensitivity;
        document.getElementById('sensitivityValue').textContent = e.target.value + 'x';
    });

    // Behind toggle
    const behindToggle = document.getElementById('behindToggle');
    behindToggle.addEventListener('change', (e) => {
        particlesBehind = e.target.checked;
        if (!particlesBehind) {
            // Particles in front - show full video
            particleCanvas.classList.add('in-front');
        } else {
            // Particles behind - use segmentation
            particleCanvas.classList.remove('in-front');
        }
    });

    // Segmentation debug toggle
    const segmentationToggle = document.getElementById('segmentationToggle');
    segmentationToggle.addEventListener('change', (e) => {
        showSegmentation = e.target.checked;
    });

    // ASCII mode toggle
    const asciiToggle = document.getElementById('asciiToggle');
    asciiToggle.addEventListener('change', (e) => {
        asciiMode = e.target.checked;
    });

    // Custom colors toggle
    const customColorsToggle = document.getElementById('customColorsToggle');
    customColorsToggle.addEventListener('change', (e) => {
        particleSettings.useCustomColors = e.target.checked;
    });

    // Color pickers
    const primaryColor = document.getElementById('primaryColor');
    primaryColor.addEventListener('input', (e) => {
        particleSettings.primaryColor = e.target.value;
    });

    const secondaryColor = document.getElementById('secondaryColor');
    secondaryColor.addEventListener('input', (e) => {
        particleSettings.secondaryColor = e.target.value;
    });

    // ASCII font size slider
    const asciiFontSlider = document.getElementById('asciiFontSlider');
    asciiFontSlider.addEventListener('input', (e) => {
        particleSettings.asciiFontSize = parseInt(e.target.value);
        document.getElementById('asciiFontValue').textContent = e.target.value;
    });

    // ASCII density slider
    const asciiDensitySlider = document.getElementById('asciiDensitySlider');
    asciiDensitySlider.addEventListener('input', (e) => {
        particleSettings.asciiDensity = parseFloat(e.target.value);
        document.getElementById('asciiDensityValue').textContent = e.target.value + 'x';
    });

    // Reset button
    const resetBtn = document.getElementById('resetBtn');
    resetBtn.addEventListener('click', resetSettings);
}

function resetSettings() {
    // Reset particle settings to defaults
    particleSettings = {
        sizeMultiplier: 1.0,
        durationMultiplier: 1.0,
        gravityMultiplier: 1.0,
        speedMultiplier: 1.0,
        spreadMultiplier: 1.0,
        particleCount: 8,
        useCustomColors: false,
        primaryColor: '#FFD700',
        secondaryColor: '#FF6347',
        asciiFontSize: 8,
        asciiDensity: 1.0
    };

    // Reset motion threshold
    motionThreshold = 22;

    // Reset particles behind
    particlesBehind = true;

    // Reset segmentation debug
    showSegmentation = false;

    // Reset ASCII mode
    asciiMode = false;

    // Update all UI elements
    document.getElementById('sizeSlider').value = 1.0;
    document.getElementById('sizeValue').textContent = '1.0x';

    document.getElementById('durationSlider').value = 1.0;
    document.getElementById('durationValue').textContent = '1.0x';

    document.getElementById('gravitySlider').value = 1.0;
    document.getElementById('gravityValue').textContent = '1.0x';

    document.getElementById('speedSlider').value = 1.0;
    document.getElementById('speedValue').textContent = '1.0x';

    document.getElementById('spreadSlider').value = 1.0;
    document.getElementById('spreadValue').textContent = '1.0x';

    document.getElementById('countSlider').value = 8;
    document.getElementById('countValue').textContent = '8';

    document.getElementById('sensitivitySlider').value = 1.0;
    document.getElementById('sensitivityValue').textContent = '1.0x';

    document.getElementById('behindToggle').checked = true;
    document.getElementById('segmentationToggle').checked = false;
    document.getElementById('asciiToggle').checked = false;

    document.getElementById('customColorsToggle').checked = false;
    document.getElementById('primaryColor').value = '#FFD700';
    document.getElementById('secondaryColor').value = '#FF6347';

    document.getElementById('asciiFontSlider').value = 8;
    document.getElementById('asciiFontValue').textContent = '8';
    document.getElementById('asciiDensitySlider').value = 1.0;
    document.getElementById('asciiDensityValue').textContent = '1.0x';

    // Trigger behind toggle change to update canvas classes
    if (!particlesBehind) {
        particleCanvas.classList.remove('in-front');
    }
}

// Recording functions
function setupRecording() {
    // Create output canvas for recording (combines all layers)
    outputCanvas = document.createElement('canvas');
    updateOutputCanvasSize();
    outputCtx = outputCanvas.getContext('2d');

    const recordBtn = document.getElementById('recordBtn');
    recordBtn.addEventListener('click', toggleRecording);

    // Add event listeners for recording settings
    document.getElementById('resolutionSelect').addEventListener('change', (e) => {
        recordingSettings.resolution = e.target.value;
        updateOutputCanvasSize();
    });

    document.getElementById('framerateSelect').addEventListener('change', (e) => {
        recordingSettings.framerate = parseInt(e.target.value);
    });

    document.getElementById('formatSelect').addEventListener('change', (e) => {
        recordingSettings.format = e.target.value;
    });

    document.getElementById('bitrateSelect').addEventListener('change', (e) => {
        recordingSettings.bitrate = parseInt(e.target.value);
    });
}

function updateOutputCanvasSize() {
    const resolutions = {
        '720p': { width: 1280, height: 720 },
        '1080p': { width: 1920, height: 1080 },
        '4k': { width: 3840, height: 2160 }
    };
    const res = resolutions[recordingSettings.resolution];
    outputCanvas.width = res.width;
    outputCanvas.height = res.height;
}

function toggleRecording() {
    if (isRecording) {
        stopRecording();
    } else {
        startRecording();
    }
}

function startRecording() {
    recordedChunks = [];
    lastRecordingFrameTime = performance.now();

    // Create canvas stream with 0 fps (manual frame capture)
    canvasStream = outputCanvas.captureStream(0);
    const videoTrack = canvasStream.getVideoTracks()[0];

    // Determine MIME type based on user selection or auto-detect
    let mimeType;
    let fileExtension = '.webm';

    if (recordingSettings.format === 'auto') {
        const mimeTypes = [
            'video/mp4;codecs=hevc',
            'video/mp4;codecs=h265',
            'video/mp4;codecs=avc1',
            'video/webm;codecs=vp9',
            'video/webm;codecs=vp8',
            'video/webm'
        ];

        for (const type of mimeTypes) {
            if (MediaRecorder.isTypeSupported(type)) {
                mimeType = type;
                if (type.includes('mp4')) {
                    fileExtension = '.mp4';
                }
                break;
            }
        }
    } else {
        // Use user-specified format
        const formatMap = {
            'mp4-h265': { mime: 'video/mp4;codecs=hevc', ext: '.mp4' },
            'mp4-h264': { mime: 'video/mp4;codecs=avc1', ext: '.mp4' },
            'webm-vp9': { mime: 'video/webm;codecs=vp9', ext: '.webm' },
            'webm-vp8': { mime: 'video/webm;codecs=vp8', ext: '.webm' }
        };

        const format = formatMap[recordingSettings.format];
        if (format && MediaRecorder.isTypeSupported(format.mime)) {
            mimeType = format.mime;
            fileExtension = format.ext;
        } else {
            alert(`Format ${recordingSettings.format} not supported. Using auto-detect.`);
            mimeType = 'video/webm';
        }
    }

    // Use user-specified bitrate and framerate
    const options = {
        mimeType: mimeType,
        videoBitsPerSecond: recordingSettings.bitrate
    };

    try {
        mediaRecorder = new MediaRecorder(canvasStream, options);

        mediaRecorder.ondataavailable = (event) => {
            if (event.data.size > 0) {
                recordedChunks.push(event.data);
            }
        };

        mediaRecorder.onstop = () => {
            saveRecording();
        };

        mediaRecorder.start(100); // Collect data every 100ms
        isRecording = true;
        recordingStartTime = Date.now();

        // Start dedicated rendering interval at exact target framerate
        const frameInterval = 1000 / recordingSettings.framerate;
        recordingRenderInterval = setInterval(() => {
            compositeToOutputCanvas();
            // Request frame from video track
            if (videoTrack && videoTrack.requestFrame) {
                videoTrack.requestFrame();
            }
        }, frameInterval);

        // Update UI
        document.getElementById('recordBtn').textContent = 'Stop Recording';
        document.getElementById('recordBtn').style.borderColor = '#ff4444';
        document.getElementById('recordBtn').style.color = '#ff4444';
        document.getElementById('recordingStatus').style.display = 'block';

        // Start recording timer
        recordingInterval = setInterval(updateRecordingTime, 100);

        console.log('Recording started with', mimeType);
    } catch (error) {
        console.error('Error starting recording:', error);
        alert('Failed to start recording. Please try again.');
    }
}

function stopRecording() {
    if (mediaRecorder && isRecording) {
        mediaRecorder.stop();
        isRecording = false;

        // Clear recording timer
        if (recordingInterval) {
            clearInterval(recordingInterval);
            recordingInterval = null;
        }

        // Clear rendering interval
        if (recordingRenderInterval) {
            clearInterval(recordingRenderInterval);
            recordingRenderInterval = null;
        }

        // Reset UI
        document.getElementById('recordBtn').textContent = 'Start Recording';
        document.getElementById('recordBtn').style.borderColor = 'var(--border)';
        document.getElementById('recordBtn').style.color = 'var(--text-main)';
        document.getElementById('recordingStatus').style.display = 'none';

        console.log('Recording stopped');
    }
}

function updateRecordingTime() {
    if (isRecording) {
        const elapsed = Math.floor((Date.now() - recordingStartTime) / 1000);
        const minutes = Math.floor(elapsed / 60).toString().padStart(2, '0');
        const seconds = (elapsed % 60).toString().padStart(2, '0');
        document.getElementById('recordingTime').textContent = `${minutes}:${seconds}`;
    }
}

function saveRecording() {
    if (recordedChunks.length === 0) {
        console.log('No recorded data');
        return;
    }

    // Determine file type from recorded data
    const mimeType = recordedChunks[0].type;
    const isMP4 = mimeType.includes('mp4');

    // Create blob from recorded chunks
    const blob = new Blob(recordedChunks, { type: mimeType });

    // Create download link
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.style.display = 'none';
    a.href = url;
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, -5);
    const extension = isMP4 ? '.mp4' : '.webm';
    a.download = `webcam-particles-${timestamp}${extension}`;

    document.body.appendChild(a);
    a.click();

    // Cleanup
    setTimeout(() => {
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
    }, 100);

    console.log('Recording saved');
    recordedChunks = [];
}

// Composite all layers to output canvas for recording
function compositeToOutputCanvas() {
    if (!outputCanvas || !isRecording) return;

    outputCtx.clearRect(0, 0, outputCanvas.width, outputCanvas.height);

    // Draw webcam (mirrored)
    outputCtx.save();
    outputCtx.scale(-1, 1);
    outputCtx.translate(-outputCanvas.width, 0);
    outputCtx.drawImage(video, 0, 0, outputCanvas.width, outputCanvas.height);
    outputCtx.restore();

    // Draw particles (WebGL canvas - use directly, no need for transformation)
    outputCtx.drawImage(particleCanvas, 0, 0, outputCanvas.width, outputCanvas.height);

    // Draw ASCII overlay if ASCII mode is enabled
    if (asciiMode) {
        outputCtx.drawImage(asciiOverlayCanvas, 0, 0, outputCanvas.width, outputCanvas.height);
    }

    // Draw person canvas if particles behind mode
    if (particlesBehind && !showSegmentation) {
        outputCtx.drawImage(personCanvas, 0, 0, outputCanvas.width, outputCanvas.height);
    }

    // Draw debug if enabled
    if (showSegmentation) {
        outputCtx.drawImage(personCanvas, 0, 0, outputCanvas.width, outputCanvas.height);
    }
}

// Start the application
init();
setupRecording();
setupPresets();

// Preset management
function setupPresets() {
    loadPresets();

    const saveBtn = document.getElementById('savePresetBtn');
    saveBtn.addEventListener('click', savePreset);
}

function savePreset() {
    const presetName = prompt('Enter preset name:');
    if (!presetName || presetName.trim() === '') return;

    const preset = {
        name: presetName.trim(),
        particleType: currentParticleType,
        settings: { ...particleSettings },
        motionThreshold: motionThreshold,
        particlesBehind: particlesBehind
    };

    // Load existing presets
    let presets = JSON.parse(localStorage.getItem('particlePresets') || '[]');

    // Add new preset
    presets.push(preset);

    // Save to localStorage
    localStorage.setItem('particlePresets', JSON.stringify(presets));

    // Refresh preset list
    loadPresets();
}

function loadPresets() {
    const presets = JSON.parse(localStorage.getItem('particlePresets') || '[]');
    const presetList = document.getElementById('presetList');

    presetList.innerHTML = '';

    presets.forEach((preset, index) => {
        const li = document.createElement('li');
        li.className = 'preset-item';

        const nameSpan = document.createElement('span');
        nameSpan.textContent = preset.name;
        nameSpan.style.cursor = 'pointer';
        nameSpan.addEventListener('click', () => applyPreset(preset));

        const deleteBtn = document.createElement('button');
        deleteBtn.textContent = '×';
        deleteBtn.className = 'preset-delete';
        deleteBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            deletePreset(index);
        });

        li.appendChild(nameSpan);
        li.appendChild(deleteBtn);
        presetList.appendChild(li);
    });
}

function applyPreset(preset) {
    // Apply particle type
    currentParticleType = preset.particleType;
    document.getElementById('particleType').value = preset.particleType;
    document.querySelectorAll('.effect-list li').forEach(li => {
        li.classList.remove('active');
        if (li.getAttribute('data-value') === preset.particleType) {
            li.classList.add('active');
        }
    });

    // Apply settings
    particleSettings = { ...preset.settings };

    // Update UI sliders
    document.getElementById('sizeSlider').value = preset.settings.sizeMultiplier;
    document.getElementById('sizeValue').textContent = preset.settings.sizeMultiplier + 'x';

    document.getElementById('durationSlider').value = preset.settings.durationMultiplier;
    document.getElementById('durationValue').textContent = preset.settings.durationMultiplier + 'x';

    document.getElementById('gravitySlider').value = preset.settings.gravityMultiplier;
    document.getElementById('gravityValue').textContent = preset.settings.gravityMultiplier + 'x';

    document.getElementById('speedSlider').value = preset.settings.speedMultiplier;
    document.getElementById('speedValue').textContent = preset.settings.speedMultiplier + 'x';

    document.getElementById('spreadSlider').value = preset.settings.spreadMultiplier;
    document.getElementById('spreadValue').textContent = preset.settings.spreadMultiplier + 'x';

    document.getElementById('countSlider').value = preset.settings.particleCount;
    document.getElementById('countValue').textContent = preset.settings.particleCount;

    // Apply motion threshold
    motionThreshold = preset.motionThreshold;
    const sensitivity = 22 / preset.motionThreshold;
    document.getElementById('sensitivitySlider').value = sensitivity.toFixed(1);
    document.getElementById('sensitivityValue').textContent = sensitivity.toFixed(1) + 'x';

    // Apply particles behind toggle
    particlesBehind = preset.particlesBehind;
    document.getElementById('behindToggle').checked = preset.particlesBehind;
}

function deletePreset(index) {
    if (!confirm('Delete this preset?')) return;

    let presets = JSON.parse(localStorage.getItem('particlePresets') || '[]');
    presets.splice(index, 1);
    localStorage.setItem('particlePresets', JSON.stringify(presets));

    loadPresets();
}
