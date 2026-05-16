 // DOM Elements
        const videoElement = document.getElementById('input_video');
        const videoCanvas = document.getElementById('videoCanvas');
        const drawingCanvas = document.getElementById('drawingCanvas');
        const cursorCanvas = document.getElementById('cursorCanvas');
        const loadingScreen = document.getElementById('loading');
        
        const colorPicker = document.getElementById('colorPicker');
        const brushSize = document.getElementById('brushSize');
        const clearBtn = document.getElementById('clearBtn');

        // Contexts
        const videoCtx = videoCanvas.getContext('2d');
        const drawCtx = drawingCanvas.getContext('2d', { willReadFrequently: true });
        const cursorCtx = cursorCanvas.getContext('2d');

        // State Variables
        let isDrawingState = false;
        let lastX = 0;
        let lastY = 0;

        // Resize Canvas to fit screen
        function resizeCanvases() {
            const w = window.innerWidth;
            const h = window.innerHeight;
            
            [videoCanvas, drawingCanvas, cursorCanvas].forEach(canvas => {
                // Keep the drawing intact when resizing if possible, but for simplicity here we re-assign
                const temp = canvas === drawingCanvas ? drawCtx.getImageData(0, 0, canvas.width, canvas.height) : null;
                canvas.width = w;
                canvas.height = h;
                if (temp) drawCtx.putImageData(temp, 0, 0);
            });
        }
        window.addEventListener('resize', resizeCanvases);
        resizeCanvases(); // Initial size

        // Clear Canvas Button
        clearBtn.addEventListener('click', () => {
            drawCtx.clearRect(0, 0, drawingCanvas.width, drawingCanvas.height);
        });

        // Initialize MediaPipe Hands
        const hands = new Hands({
            locateFile: (file) => {
                return `https://cdn.jsdelivr.net/npm/@mediapipe/hands/${file}`;
            }
        });

        hands.setOptions({
            maxNumHands: 1,
            modelComplexity: 1,
            minDetectionConfidence: 0.7,
            minTrackingConfidence: 0.7
        });

        hands.onResults(onResults);

        // Start Camera
        const camera = new Camera(videoElement, {
            onFrame: async () => {
                await hands.send({image: videoElement});
            },
            width: 1280,
            height: 720
        });
        camera.start();

        // Main processing loop
        function onResults(results) {
            // Hide loading screen on first frame
            if (loadingScreen.style.display !== 'none') {
                loadingScreen.style.display = 'none';
            }

            const w = drawingCanvas.width;
            const h = drawingCanvas.height;

            // 1. Draw video background
            videoCtx.clearRect(0, 0, w, h);
            videoCtx.drawImage(results.image, 0, 0, w, h);

            // 2. Clear cursor canvas for the new frame
            cursorCtx.clearRect(0, 0, w, h);

            if (results.multiHandLandmarks && results.multiHandLandmarks.length > 0) {
                const landmarks = results.multiHandLandmarks[0];
                
                // Fingers check (Tip Y < PIP Y means finger is up)
                const indexUp = landmarks[8].y < landmarks[6].y;
                const middleUp = landmarks[12].y < landmarks[10].y;
                const ringUp = landmarks[16].y < landmarks[14].y;
                const pinkyUp = landmarks[20].y < landmarks[18].y;

                // Coordinates for index tip and palm center
                const ix = landmarks[8].x * w;
                const iy = landmarks[8].y * h;
                
                const palmX = landmarks[9].x * w; // Middle finger MCP used as rough palm center
                const palmY = landmarks[9].y * h;

                // --- GESTURE LOGIC ---

                // DRAW: Only Index finger is up
                if (indexUp && !middleUp && !ringUp && !pinkyUp) {
                    drawCursor(ix, iy, colorPicker.value, brushSize.value, "draw");

                    if (!isDrawingState) {
                        lastX = ix;
                        lastY = iy;
                        isDrawingState = true;
                    }

                    // Setup Neon Glow
                    drawCtx.globalCompositeOperation = 'source-over';
                    drawCtx.beginPath();
                    drawCtx.moveTo(lastX, lastY);
                    drawCtx.lineTo(ix, iy);
                    drawCtx.strokeStyle = colorPicker.value;
                    drawCtx.lineWidth = brushSize.value;
                    drawCtx.lineCap = 'round';
                    drawCtx.lineJoin = 'round';
                    drawCtx.shadowBlur = 15;
                    drawCtx.shadowColor = colorPicker.value;
                    drawCtx.stroke();

                    lastX = ix;
                    lastY = iy;
                }
                
                // ERASE: All 4 fingers are up (Open Palm)
                else if (indexUp && middleUp && ringUp && pinkyUp) {
                    isDrawingState = false;
                    drawCursor(palmX, palmY, '#ffffff', 50, "erase");

                    // Erase on the drawing canvas
                    drawCtx.globalCompositeOperation = 'destination-out';
                    drawCtx.beginPath();
                    drawCtx.arc(palmX, palmY, 50, 0, 2 * Math.PI);
                    drawCtx.fill();
                    
                    // Reset shadow for performance/safety
                    drawCtx.shadowBlur = 0; 
                }
                
                // PAUSE: All fingers down (Closed Fist)
                else if (!indexUp && !middleUp && !ringUp && !pinkyUp) {
                    isDrawingState = false;
                    drawCursor(palmX, palmY, '#ff3366', 10, "pause");
                }
                
                // TRANSITION / UNKNOWN: Reset drawing state so it doesn't jump
                else {
                    isDrawingState = false;
                }
            } else {
                // No hands detected
                isDrawingState = false;
            }
        }

        // Visual Feedback for current action
        function drawCursor(x, y, color, size, mode) {
            cursorCtx.beginPath();
            if (mode === "draw") {
                cursorCtx.arc(x, y, size / 2, 0, 2 * Math.PI);
                cursorCtx.fillStyle = color;
                cursorCtx.shadowBlur = 10;
                cursorCtx.shadowColor = color;
                cursorCtx.fill();
            } else if (mode === "erase") {
                cursorCtx.arc(x, y, size, 0, 2 * Math.PI);
                cursorCtx.fillStyle = "rgba(255, 255, 255, 0.2)";
                cursorCtx.fill();
                cursorCtx.strokeStyle = "white";
                cursorCtx.lineWidth = 2;
                cursorCtx.stroke();
            } else if (mode === "pause") {
                cursorCtx.arc(x, y, size, 0, 2 * Math.PI);
                cursorCtx.fillStyle = color;
                cursorCtx.fill();
            }
            cursorCtx.shadowBlur = 0; // reset
        }