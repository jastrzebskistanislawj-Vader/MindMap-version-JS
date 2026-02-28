// Ten plik zawiera logikę bezpośrednich interakcji z płótnem i elementami na nim
// (przeciąganie, zmiana rozmiaru, zaznaczanie, przesuwanie, zoom).

// Helper function to check if layouts are compatible for content pasting
function areLayoutsCompatible(sourceElements, targetElements) {
    if (!sourceElements || !targetElements || sourceElements.length !== targetElements.length) {
        return false;
    }
    for (let i = 0; i < sourceElements.length; i++) {
        if (sourceElements[i].type !== targetElements[i].type) {
            return false;
        }
    }
    return true;
}

function updateView() {
    viewport.style.transform = `translate(${panX}px, ${panY}px) scale(${scale})`;
    updateGridBackground();

    // Aktualizuj pozycję paska narzędzi układu, jeśli jest widoczny
    const editingNode = document.querySelector('.node.layout-editing');
    if (editingNode) {
        showLayoutToolbar(editingNode);
    }
}

window.screenToWorld = function(sx, sy) {
    const canvasRect = canvas.getBoundingClientRect();
    return {
        x: (sx - canvasRect.left - panX) / scale,
        y: (sy - canvasRect.top - panY) / scale
    };
}

function selectNode(nodeEl) {
    if (!nodeEl || !nodeEl.id) {
        console.warn('selectNode: Invalid node element provided');
        return;
    }
    
    // Check if node already selected
    if (selectedNodes.has(nodeEl.id)) {
        return;
    }
    
    // Verify node exists in DOM and nodes array
    const nodeData = nodes.find(n => n.id === nodeEl.id);
    const domElement = document.getElementById(nodeEl.id);
    
    if (!nodeData || !domElement) {
        console.warn('selectNode: Node not found in data or DOM:', nodeEl.id);
        return;
    }
    
    selectedNodes.add(nodeEl.id);
    domElement.classList.add('selected');
    updateAlignmentButtonsVisibility();
    
    console.log('Selected node:', nodeEl.id, 'Total selected:', selectedNodes.size);
}

function deselectNode(nodeEl) {
    if (!nodeEl || !nodeEl.id) {
        console.warn('deselectNode: Invalid node element provided');
        return;
    }
    
    // Check if node is actually selected
    if (!selectedNodes.has(nodeEl.id)) {
        return;
    }
    
    // Remove from selection set
    selectedNodes.delete(nodeEl.id);
    
    // Remove visual selection from DOM element
    const domElement = document.getElementById(nodeEl.id);
    if (domElement) {
        domElement.classList.remove('selected');
    } else {
        console.warn('deselectNode: DOM element not found for node:', nodeEl.id);
    }
    
    // Also remove from the passed element if different
    if (nodeEl !== domElement && nodeEl.classList) {
        nodeEl.classList.remove('selected');
    }
    
    updateAlignmentButtonsVisibility();
    
    console.log('Deselected node:', nodeEl.id, 'Total selected:', selectedNodes.size);
}

function clearSelection() {
    console.log('Clearing selection of', selectedNodes.size, 'nodes');
    
    // Remove selection class from all selected nodes
    selectedNodes.forEach(nodeId => {
        const nodeEl = document.getElementById(nodeId);
        if (nodeEl) {
            nodeEl.classList.remove('selected');
        } else {
            console.warn('clearSelection: Node element not found in DOM:', nodeId);
        }
    });
    
    // Clear the selection set
    selectedNodes.clear();
    updateAlignmentButtonsVisibility();
    
    console.log('Selection cleared, remaining selected:', selectedNodes.size);
}

// Utility function to validate and clean up the selection
function validateAndCleanSelection() {
    const invalidNodes = [];
    const validNodes = new Set();
    
    console.log('Validating selection of', selectedNodes.size, 'nodes');
    
    selectedNodes.forEach(nodeId => {
        const nodeData = nodes.find(n => n.id === nodeId);
        const nodeElement = document.getElementById(nodeId);
        
        if (nodeData && nodeElement) {
            validNodes.add(nodeId);
            // Ensure the visual selection is correct
            if (!nodeElement.classList.contains('selected')) {
                nodeElement.classList.add('selected');
                console.log('Fixed missing selection class for node:', nodeId);
            }
        } else {
            invalidNodes.push(nodeId);
            console.warn('Found invalid node in selection:', nodeId, 'nodeData:', !!nodeData, 'nodeElement:', !!nodeElement);
            
            // Remove selection class if element exists but data doesn't
            if (nodeElement) {
                nodeElement.classList.remove('selected');
            }
        }
    });
    
    // Update selectedNodes to only contain valid nodes
    if (invalidNodes.length > 0) {
        selectedNodes.clear();
        validNodes.forEach(nodeId => selectedNodes.add(nodeId));
        
        console.log('Cleaned selection: removed', invalidNodes.length, 'invalid nodes, kept', validNodes.size, 'valid nodes');
        updateAlignmentButtonsVisibility();
        
        return invalidNodes.length;
    }
    
    return 0;
}

function onMouseDown(e) {
    const nodeEl = e.target.closest('.node');
    if (nodeEl) {
        const nodeData = nodes.find(n => n.id === nodeEl.id);
        if (nodeData && nodeData.isLocked) {
            // If left-clicking a locked node, treat it as a canvas pan
            if (e.button === 0) {
                e.preventDefault();
                isPanning = true;
                canvas.classList.add('panning');
                panStart.x = e.clientX - panX;
                panStart.y = e.clientY - panY;
                document.addEventListener('mousemove', onPanMove);
                document.addEventListener('mouseup', onPanEnd, { once: true });
            }
            return; // Prevent any other node interaction
        }
    }
    // Only allow left mouse button for node dragging
    if (e.button !== 0) return;
    
    // Prevent dragging if clicking on an editable element or special handles
    if (e.target.isContentEditable || 
        isStyleCopyMode || 
        isSizeCopyMode || 
        isLayoutCopyMode || 
        isContentCopyMode || 
        e.target.classList.contains('connection-handle') || 
        e.target.classList.contains('resize-handle')) {
        return;
    }
    
    // Prevent default browser behavior (like text selection)
    e.preventDefault();
    e.stopPropagation();
    
    // Find the closest node element
    activeNode = e.target.closest('.node');
    if (!activeNode) return;

    // If the node being dragged is the copy source, clear the clipboard
    if (copySourceNodeEl && activeNode.id === copySourceNodeEl.id) {
        clearClipboard();
    }

    // Deselect any active custom element if clicking on the node background
    if (!e.target.classList.contains('custom-element') && !e.target.classList.contains('resize-dot')) {
        const selectedCustom = activeNode.querySelector('.custom-element.selected');
        if (selectedCustom) {
            selectedCustom.classList.remove('selected');
            hideCustomElementStyleEditor();
        }
    }

    // Prevent dragging in layout editing mode
    const clickedNodeIsLayout = activeNode.classList.contains('layout-editing');

    // --- Logika zaznaczania przy kliknięciu na węzeł ---
    if (e.shiftKey) {
        if (selectedNodes.has(activeNode.id)) {
            deselectNode(activeNode);
        } else {
            selectNode(activeNode);
        }
    } else {
        // Jeśli kliknięty węzeł nie jest częścią zaznaczenia, wyczyść je i zaznacz tylko ten jeden.
        if (!selectedNodes.has(activeNode.id)) {
            clearSelection();
            selectNode(activeNode);
        }
    }
    // Start dragging only if the node is not in layout-editing mode
    if (!clickedNodeIsLayout) {
        isDragging = true;
        activeNode.classList.add('dragging');

        // Store start positions of all selected nodes before dragging
        window.dragStartPositions = new Map();
        if (selectedNodes.has(activeNode.id)) {
            // Store positions for all selected nodes if dragging a selected node
            selectedNodes.forEach(nodeId => {
                const nodeEl = document.getElementById(nodeId);
                if (nodeEl) {
                    window.dragStartPositions.set(nodeEl, {
                        x: parseFloat(nodeEl.style.left),
                        y: parseFloat(nodeEl.style.top)
                    });
                }
            });
        } else {
            // Store position only for the dragged node
            window.dragStartPositions.set(activeNode, {
                x: parseFloat(activeNode.style.left),
                y: parseFloat(activeNode.style.top)
            });
        }

        document.addEventListener('mousemove', onMouseMove);
        document.addEventListener('mouseup', onMouseUp);
    } else {
        // For layout-editing nodes we don't start dragging; ensure dragStartPositions cleared
        window.dragStartPositions = null;
        document.addEventListener('mouseup', onMouseUp);
    }
}

function onMouseMove(e) {
    if (!isDragging || !activeNode) return;
    e.preventDefault();

    const dx = e.movementX / scale;
    const dy = e.movementY / scale;

    // Jeśli przeciągamy grupę zaznaczonych węzłów
    if (selectedNodes.size > 1 && selectedNodes.has(activeNode.id)) {
        selectedNodes.forEach(nodeId => {
            const nodeToMove = document.getElementById(nodeId);
            if (nodeToMove && !nodeToMove.classList.contains('layout-editing')) {
                const currentLeft = parseFloat(nodeToMove.style.left);
                const currentTop = parseFloat(nodeToMove.style.top);
                nodeToMove.style.left = `${currentLeft + dx}px`;
                nodeToMove.style.top = `${currentTop + dy}px`;
                updateConnectionsForNode(nodeId);
            }
        });
        const editingNode = document.querySelector('.node.layout-editing');
        if (editingNode && selectedNodes.has(editingNode.id)) {
            const selectedCustomEl = editingNode.querySelector('.custom-element.selected');
            if (selectedCustomEl) {
                showCustomElementStyleEditor(selectedCustomEl);
            }
        }
    } else { // Przeciąganie pojedynczego węzła
        const currentLeft = parseFloat(activeNode.style.left);
        const currentTop = parseFloat(activeNode.style.top);
        activeNode.style.left = `${currentLeft + dx}px`;
        activeNode.style.top = `${currentTop + dy}px`;
        updateConnectionsForNode(activeNode.id);

        const editingNode = document.querySelector('.node.layout-editing');
        if (editingNode && editingNode.id === activeNode.id) {
            const selectedCustomEl = editingNode.querySelector('.custom-element.selected');
            if (selectedCustomEl) {
                showCustomElementStyleEditor(selectedCustomEl);
            }
        }
    }
}

function onMouseUp() {
    if (!isDragging || !activeNode) return;

    const finalElement = activeNode;

    isDragging = false;
    activeNode.classList.remove('dragging');

    // Apply grid snapping if needed
    if (isGridActive && isSnapActive) {
        if (selectedNodes.has(finalElement.id)) {
            selectedNodes.forEach(nodeId => {
                const nodeToSnap = document.getElementById(nodeId);
                if (nodeToSnap) snapNodeToGrid(nodeToSnap, snapPoint);
            });
        }
    }

    // Create and execute move command only if nodes actually moved
    const movedNodes = [];
    const startPositions = [];
    const endPositions = [];
    let hadMovement = false;

    window.dragStartPositions.forEach((startPos, nodeEl) => {
        const currentX = parseFloat(nodeEl.style.left);
        const currentY = parseFloat(nodeEl.style.top);
        
        // Check if the node actually moved
        if (Math.abs(startPos.x - currentX) > 0.1 || Math.abs(startPos.y - currentY) > 0.1) {
            hadMovement = true;
            movedNodes.push(nodeEl);
            startPositions.push({ x: startPos.x, y: startPos.y });
            endPositions.push({ x: currentX, y: currentY });
        }
    });

    // Only create an undo command if there was actual movement
    if (hadMovement) {
        const moveCommand = new MoveNodeCommand(movedNodes, startPositions, endPositions, window.connections);
        window.undoRedoManager.execute(moveCommand);
    }

    // Clean up
    window.dragStartPositions = null;
    activeNode = null;
    document.removeEventListener('mousemove', onMouseMove);
    document.removeEventListener('mouseup', onMouseUp);
}

function onNodeDragOver(e) {
    e.preventDefault();
    e.stopPropagation();
    // Sprawdź, czy przeciągany jest plik
    if (e.dataTransfer.types.includes('Files')) {
        e.currentTarget.classList.add('drop-target');
    }
}

function onNodeDragLeave(e) {
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.classList.remove('drop-target');
}

function onNodeDrop(e) {
    e.preventDefault();
    e.stopPropagation();
    const nodeEl = e.currentTarget;
    nodeEl.classList.remove('drop-target');

    const nodeData = nodes.find(n => n.id === nodeEl.id);
    if (!nodeData) return;

    handleDroppedImage(e, (relativePath) => {
        nodeData.styles.backgroundImage = relativePath;
        applyStylesToElement(nodeEl, nodeData);
        if (currentNodeForStyle && currentNodeForStyle.id === nodeEl.id) {
            updateStyleEditorUI();
        }
    });
}

function onResizeHandleMouseDown(e) {
    const nodeEl = e.target.closest('.node');
    if(nodeEl) {
        const nodeData = nodes.find(n => n.id === nodeEl.id);
        if (nodeData && nodeData.isLocked) {
            return; // Do not allow resizing locked nodes
        }
    }
    if (isStyleCopyMode || isSizeCopyMode) return;
    e.preventDefault(); // Zapobiegaj domyślnym akcjom przeglądarki (np. zaznaczaniu tekstu)
    e.stopPropagation(); // Prevent node dragging
    activeNode = e.target.closest('.node');
    if (!activeNode) return;

    isResizing = true;
    
    resizeStart.x = e.clientX;
    resizeStart.y = e.clientY;
    
    // Get computed style to handle initial auto width/height
    const computedStyle = window.getComputedStyle(activeNode);
    resizeStart.width = parseFloat(computedStyle.width);
    resizeStart.height = parseFloat(computedStyle.height);

    // Store initial size for undo/redo
    window.resizeStartSize = {
        width: resizeStart.width,
        height: resizeStart.height
    };

    // Store starting sizes/positions of custom elements so we can apply
    // additive deltas for elements with `isRelative === true` during node resize.
    try {
        const nodeId = activeNode.id;
        const nodeData = nodes.find(n => n.id === nodeId);
        if (nodeData && nodeData.customElements) {
            window.resizeChildStartSizes = window.resizeChildStartSizes || {};
            window.resizeChildStartSizes[nodeId] = nodeData.customElements.map(el => {
                const dom = document.getElementById(el.id);
                return dom ? { id: el.id, left: parseFloat(dom.style.left) || 0, top: parseFloat(dom.style.top) || 0, width: dom.offsetWidth, height: dom.offsetHeight } : { id: el.id, left: 0, top: 0, width: 0, height: 0 };
            });
        }
    } catch (err) {
        console.warn('Failed to capture child start sizes for resize:', err);
    }

    document.addEventListener('mousemove', onResizeMove);
    document.addEventListener('mouseup', onResizeEnd);
}

function onResizeMove(e) {
    if (!isResizing || !activeNode) return;

    const dx = e.clientX - resizeStart.x;
    const dy = e.clientY - resizeStart.y;

    let newWidth = resizeStart.width + (dx / scale);
    let newHeight = resizeStart.height + (dy / scale);

    if (isGridActive && isSnapActive) {
        const nodeLeft = parseFloat(activeNode.style.left);
        const nodeTop = parseFloat(activeNode.style.top);

        const snappedRight = snapToGrid(nodeLeft + newWidth, gridX);
        const snappedBottom = snapToGrid(nodeTop + newHeight, gridY);

        newWidth = snappedRight - nodeLeft;
        newHeight = snappedBottom - nodeTop;
    }

    // Enforce min dimensions (from CSS)
    activeNode.style.width = `${Math.max(100, newWidth)}px`;
    activeNode.style.height = `${Math.max(40, newHeight)}px`;

    updateConnectionsForNode(activeNode.id);
    if (activeNode.classList.contains('layout-editing')) {
        const selectedCustomEl = activeNode.querySelector('.custom-element.selected');
        if (selectedCustomEl) {
            showCustomElementStyleEditor(selectedCustomEl);
        }
    }
}

function onResizeEnd() {
    if (!isResizing || !activeNode) return;

    const finalNode = activeNode;
    const startSize = window.resizeStartSize;
    const endSize = {
        width: parseFloat(finalNode.style.width),
        height: parseFloat(finalNode.style.height)
    };

    // Only create resize command if size actually changed
    if (Math.abs(startSize.width - endSize.width) > 0.1 || 
        Math.abs(startSize.height - endSize.height) > 0.1) {
        const resizeCommand = new ResizeNodeCommand(finalNode, startSize, endSize);
        window.undoRedoManager.execute(resizeCommand);
    }

    // Clean up
    isResizing = false;
    activeNode = null;
    window.resizeStartSize = null;
    // Clear stored child start sizes
    if (window.resizeChildStartSizes) {
        window.resizeChildStartSizes = null;
    }
    document.removeEventListener('mousemove', onResizeMove);
    document.removeEventListener('mouseup', onResizeEnd);
}

function onConnectionHandleMouseDown(e) {
    if (isStyleCopyMode || isSizeCopyMode) return;
    e.preventDefault(); // Zapobiegaj domyślnym akcjom przeglądarki
    e.stopPropagation(); // Zapobiegaj uruchomieniu przeciągania całego węzła
    isDrawingConnection = true;
    connectionStartNode = e.target.closest('.node');

    tempLine = document.createElementNS('http://www.w3.org/2000/svg', 'line');
    tempLine.setAttribute('stroke', '#007bff');
    tempLine.setAttribute('stroke-width', '2');
    tempLine.setAttribute('stroke-dasharray', '5,5'); // Linia przerywana
    svg.appendChild(tempLine);

    // Oblicz punkt startowy w koordynatach "świata" na podstawie stylu węzła
    const startX = parseFloat(connectionStartNode.style.left) + connectionStartNode.offsetWidth / 2;
    const startY = parseFloat(connectionStartNode.style.top) + connectionStartNode.offsetHeight / 2;

    // Przekonwertuj pozycję myszy z koordynatów ekranu na koordynaty "świata"
    const worldMouse = screenToWorld(e.clientX, e.clientY);

    tempLine.setAttribute('x1', startX + SVG_OFFSET);
    tempLine.setAttribute('y1', startY + SVG_OFFSET);
    tempLine.setAttribute('x2', worldMouse.x + SVG_OFFSET);
    tempLine.setAttribute('y2', worldMouse.y + SVG_OFFSET);

    document.addEventListener('mousemove', onConnectionDraw);
    document.addEventListener('mouseup', onConnectionEnd);
}

function onConnectionDraw(e) {
    if (!isDrawingConnection) return;
    // Na bieżąco konwertuj pozycję myszy na koordynaty "świata"
    const worldMouse = screenToWorld(e.clientX, e.clientY);
    tempLine.setAttribute('x2', worldMouse.x + SVG_OFFSET);
    tempLine.setAttribute('y2', worldMouse.y + SVG_OFFSET);
}

function onConnectionEnd(e) {
    const endNode = e.target.closest('.node');

    // Sprawdź, czy upuszczono na innym węźle
    if (endNode && endNode.id !== connectionStartNode.id) {
        createConnection(connectionStartNode, endNode);
    }

    // Sprzątanie
    tempLine.remove();
    isDrawingConnection = false;
    connectionStartNode = null;
    tempLine = null;
    document.removeEventListener('mousemove', onConnectionDraw);
    document.removeEventListener('mouseup', onConnectionEnd);
}

window.updateConnectionsForNode = function(nodeId) {
    window.connections.forEach(conn => {
        if (conn.from === nodeId || conn.to === nodeId) {
            updateLinePosition(conn);
        }
    });
}

function applyConnectionStyles(connection) {
    if (!connection || !connection.line) return;

    // Get the user-defined styles or use defaults
    const styles = Object.assign({}, DEFAULT_CONNECTION_STYLES, connection.styles || {});

    // Apply styles to line
    connection.line.setAttribute('stroke', styles.color);
    connection.line.setAttribute('stroke-width', styles.strokeWidth);

    // Apply z-index if it exists
    if (connection.lineGroup) {
        connection.lineGroup.style.zIndex = styles.zIndex || 5;

        // Update z-index order
        const groups = Array.from(window.connectionsContainer.children);
        groups.sort((a, b) => {
            const zIndexA = parseInt(a.style.zIndex) || 0;
            const zIndexB = parseInt(b.style.zIndex) || 0;
            return zIndexA - zIndexB;
        });
        groups.forEach(g => window.connectionsContainer.appendChild(g));
    }

    // Apply arrow markers
    if (styles.arrowStart === 'arrow') {
        connection.line.setAttribute('marker-start', 'url(#arrowMarkerStart)');
    } else {
        connection.line.removeAttribute('marker-start');
    }
    if (styles.arrowEnd === 'arrow') {
        connection.line.setAttribute('marker-end', 'url(#arrowMarkerEnd)');
    } else {
        connection.line.removeAttribute('marker-end');
    }

    // Update arrow markers with current line color and size
    updateArrowMarkers(styles.color, styles.arrowSize);
}

function createConnectionElements(connection) {
    const lineGroup = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    lineGroup.style.zIndex = connection.styles.zIndex || 5;
    
    const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
    line.setAttribute('stroke', '#555');
    line.setAttribute('stroke-width', '2');
    line.style.pointerEvents = 'none';
    lineGroup.appendChild(line);

    // Sort all connection groups by z-index
    function updateConnectionOrder() {
        const groups = Array.from(window.connectionsContainer.children);
        groups.sort((a, b) => {
            const zIndexA = parseInt(a.style.zIndex) || 0;
            const zIndexB = parseInt(b.style.zIndex) || 0;
            return zIndexA - zIndexB;
        });
        groups.forEach(g => window.connectionsContainer.appendChild(g));
    }

    window.connectionsContainer.appendChild(lineGroup);
    updateConnectionOrder();
    connection.line = line;
    connection.lineGroup = lineGroup;

    const midHandle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    midHandle.setAttribute('r', '8');
    midHandle.classList.add('connection-mid-handle');
    lineGroup.appendChild(midHandle);
    connection.handle = midHandle;

    // Apply initial styles after element creation
    applyConnectionStyles(connection);
}

function applyConnectionLabelStyles(connection) {
    if (!connection || !connection.labelElement) return;

    const { labelElement, styles } = connection;
    labelElement.setAttribute('fill', styles.fontColor || '#333');
    labelElement.setAttribute('font-size', `${styles.fontSize || 14}px`);
    labelElement.setAttribute('font-weight', styles.fontWeight || 'normal');
    labelElement.setAttribute('font-style', styles.fontStyle || 'normal');
    labelElement.setAttribute('text-decoration', styles.textDecoration || 'none');
    updateLinePosition(connection);
}

function applyConnectionStyles(connection) {
    if (!connection || !connection.line) return;

    // Get the user-defined styles or use defaults
    const styles = Object.assign({}, DEFAULT_CONNECTION_STYLES, connection.styles || {});
    const line = connection.line;

    // Set line color and width
    line.setAttribute('stroke', styles.color || '#555');
    line.setAttribute('stroke-width', styles.strokeWidth || 2);

    line.setAttribute('stroke-width', styles.strokeWidth || 2);
    // 2. Zarządzaj markerami (strzałkami)
    const defs = svg.querySelector('defs');
    const arrowSize = styles.arrowSize || 6;

    // Ta funkcja tworzy/pobiera markery dla początku lub końca linii
    const createOrGetMarker = (color, type, size) => { // type to 'start' lub 'end'
        const colorHex = color.replace('#', '');
        const markerId = `arrow-${type}-${colorHex}-s${size}`;
        let marker = document.getElementById(markerId);
        if (!marker) {
            marker = document.createElementNS('http://www.w3.org/2000/svg', 'marker');
            marker.id = markerId;
            marker.setAttribute('viewBox', '0 0 10 10');
            marker.setAttribute('refX', '10'); // Końcówka strzałki
            marker.setAttribute('refY', '5');
            marker.setAttribute('markerWidth', size);
            marker.setAttribute('markerHeight', size);
            marker.setAttribute('markerUnits', 'userSpaceOnUse'); // Kluczowa zmiana: uniezależnia rozmiar strzałki od grubości linii
            
            // Atrybut 'orient' jest kluczowy dla kierunku strzałki
            if (type === 'start') {
                // Dla markerów startowych, strzałka powinna wskazywać "od" węzła.
                // 'auto-start-reverse' bierze kierunek linii, ale odwraca go o 180 stopni.
                marker.setAttribute('orient', 'auto-start-reverse');
            } else { // 'end'
                // Dla markerów końcowych, strzałka powinna podążać za kierunkiem linii.
                marker.setAttribute('orient', 'auto');
            }
            
            const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
            path.setAttribute('d', 'M 0 0 L 10 5 L 0 10 z');
            path.setAttribute('fill', color);
            
            marker.appendChild(path);
            defs.appendChild(marker);
        }
        return markerId;
    };

    // Ustaw markery na podstawie stylów
    if (styles.arrowStart === 'arrow') {
        const markerId = createOrGetMarker(styles.color, 'start', arrowSize);
        line.setAttribute('marker-start', `url(#${markerId})`);
    } else {
        line.removeAttribute('marker-start');
    }

    if (styles.arrowEnd === 'arrow') {
        const markerId = createOrGetMarker(styles.color, 'end', arrowSize);
        line.setAttribute('marker-end', `url(#${markerId})`);
    } else {
        line.removeAttribute('marker-end');
    }
}

    function deleteConnection() {
        if (!currentContextMenuTarget) return;
        const circleToRemove = currentContextMenuTarget;
        const connection = window.connections.find(conn => conn.handle === circleToRemove);

        if (connection) {
            const deleteCommand = new DeleteConnectionCommand(connection);
            window.undoRedoManager.execute(deleteCommand);
        }
        hideContextMenu();
    }window.deleteSelectedNodes = function() {
    const nodesToDelete = new Set(selectedNodes); // Iterate over a copy
    
    // If there are multiple nodes to delete, use a batch operation
    if (nodesToDelete.size > 1) {
        window.undoRedoManager.beginBatchOperation();
    }

    nodesToDelete.forEach(nodeId => {
        const nodeEl = document.getElementById(nodeId);
        if (nodeEl) {
            const deleteCommand = new DeleteNodeCommand(nodeEl, nodes, connections, selectedNodes);
            window.undoRedoManager.execute(deleteCommand);
        }
    });

    // If we were doing a batch operation, end it
    if (nodesToDelete.size > 1) {
        window.undoRedoManager.endBatchOperation();
    }

    hideContextMenu();
}

function bringNodeToFront() {
    if (!currentContextMenuTarget) return;
    const nodeData = nodes.find(n => n.id === currentContextMenuTarget.id);
    if (nodeData) {
        nodeData.zIndex = ++topNodeZ;
        nodeData.element.style.zIndex = nodeData.zIndex;
    }
    hideContextMenu();
}

function sendNodeToBack() {
    if (!currentContextMenuTarget) return;
    const nodeData = nodes.find(n => n.id === currentContextMenuTarget.id);
    if (nodeData) {
        // Znajdź najniższy z-index spośród wszystkich węzłów
        const minZ = Math.min(...nodes.map(n => n.zIndex));
        // Ustaw z-index o 1 niższy
        nodeData.zIndex = minZ - 1;
        nodeData.element.style.zIndex = nodeData.zIndex;
    }
    hideContextMenu();
}

function bringGroupToFront() {
    if (selectedNodes.size === 0) return;

    // Pobierz zaznaczone węzły i posortuj je rosnąco wg z-index, aby zachować względną kolejność
    const selectedNodeData = Array.from(selectedNodes)
        .map(id => nodes.find(n => n.id === id))
        .filter(Boolean) // Usuń ewentualne niezdefiniowane wartości
        .sort((a, b) => a.zIndex - b.zIndex);

    // Zacznij przypisywać nowe z-indexy od bieżącego szczytu
    selectedNodeData.forEach(nodeData => {
        nodeData.zIndex = ++topNodeZ;
        nodeData.element.style.zIndex = nodeData.zIndex;
    });

    hideContextMenu();
}

function sendGroupToBack() {
    if (selectedNodes.size === 0) return;

    // Znajdź bieżący minimalny z-index na całej mapie
    const minZ = Math.min(...nodes.map(n => n.zIndex));

    // Pobierz zaznaczone węzły i posortuj je malejąco, aby uniknąć konfliktów przy przypisywaniu
    const selectedNodeData = Array.from(selectedNodes)
        .map(id => nodes.find(n => n.id === id))
        .filter(Boolean)
        .sort((a, b) => b.zIndex - a.zIndex);

    let currentZ = minZ;
    selectedNodeData.forEach(nodeData => {
        currentZ -= 1;
        nodeData.zIndex = currentZ;
        nodeData.element.style.zIndex = nodeData.zIndex;
    });

    hideContextMenu();
}

function toggleGrid() {
    isGridActive = !isGridActive;
    gridToggleBtn.classList.toggle('active', isGridActive);
    gridInputsContainer.style.display = isGridActive ? 'flex' : 'none';
    updateGridBackground();
}

function toggleSnap() {
    isSnapActive = !isSnapActive;
    snapToggleBtn.classList.toggle('active', isSnapActive);
    snapOptionsContainer.style.display = isSnapActive ? 'flex' : 'none';
}

function handleSnapOptionChange(e) {
    const button = e.target.closest('button');
    if (!button || !button.dataset.snap) return;

    snapPoint = button.dataset.snap;

    snapOptionsContainer.querySelectorAll('button').forEach(btn => btn.classList.remove('active'));
    button.classList.add('active');
}

window.snapToGrid = function(value, gridSize) {
    return Math.round(value / gridSize) * gridSize;
}

function snapNodeToGrid(nodeEl, point) {
    let currentLeft = parseFloat(nodeEl.style.left);
    let currentTop = parseFloat(nodeEl.style.top);
    const nodeWidth = nodeEl.offsetWidth;
    const nodeHeight = nodeEl.offsetHeight;

    switch (point) {
        case 'center':
            nodeEl.style.left = `${window.snapToGrid(currentLeft + nodeWidth / 2, gridX) - nodeWidth / 2}px`;
            nodeEl.style.top = `${window.snapToGrid(currentTop + nodeHeight / 2, gridY) - nodeHeight / 2}px`;
            break;
        case 'topRight':
            nodeEl.style.left = `${window.snapToGrid(currentLeft + nodeWidth, gridX) - nodeWidth}px`;
            nodeEl.style.top = `${window.snapToGrid(currentTop, gridY)}px`;
            break;
        case 'topLeft':
        default:
            nodeEl.style.left = `${window.snapToGrid(currentLeft, gridX)}px`;
            nodeEl.style.top = `${window.snapToGrid(currentTop, gridY)}px`;
            break;
    }
    updateConnectionsForNode(nodeEl.id);
}

function updateGridSettings() {
    gridX = parseInt(gridXInput.value, 10) || 50;
    gridY = parseInt(gridYInput.value, 10) || 50;
    updateGridBackground();
}

function updateGridBackground() {
    if (isGridActive) {
        canvas.style.setProperty('--grid-x', `${gridX * scale}px`);
        canvas.style.setProperty('--grid-y', `${gridY * scale}px`);
        canvas.style.setProperty('--grid-offset-x', `${panX % (gridX * scale)}px`);
        canvas.style.setProperty('--grid-offset-y', `${panY % (gridY * scale)}px`);
        canvas.classList.add('grid-active');
    } else {
        canvas.classList.remove('grid-active');
    }
}

    function handleSpecialModeClick(e) {
        const targetNodeEl = e.target.closest('.node');
        const targetConnHandle = e.target.closest('.connection-mid-handle');

        // --- HANDLE EMPTY CANVAS CLICKS ---
        if (!targetNodeEl && !targetConnHandle) {
            // 1. PASTE CLONED NODE if available
            if (clonedNode) {
                const worldCoords = window.screenToWorld(e.clientX, e.clientY);
                const command = new window.CloneNodeCommand(clonedNode, worldCoords);
                if (window.undoRedoManager) {
                    window.undoRedoManager.execute(command);
                } else {
                    command.execute();
                }
            }
            return; // Early return for empty canvas clicks
        }

        // --- CLONE NODE MODE ---
        // If ONLY master copy mode is active (no other modes)
        if (isMasterCopyModeActive && !isStyleCopyMode && !isSizeCopyMode && !isLayoutCopyMode && !isContentCopyMode) {
            if (targetNodeEl && !clonedNode) {
                // COPY phase
                const nodeData = nodes.find(n => n.id === targetNodeEl.id);
                if (nodeData) {
                    clonedNode = JSON.parse(JSON.stringify(nodeData));
                    delete clonedNode.element;
                    delete clonedNode.connections;
                    toggleCopyModeBtn.classList.add('has-style');
                    setCopySource(targetNodeEl);
                }
            }
            return; // Let paste happen on next click
        }    // --- PASTE LOGIC ---
    // Zbierz wszystkie właściwości do wklejenia w jednym miejscu
    const propertiesToPaste = {};
    let isPasting = false;

    // Handle connection style copy/paste separately
    if (isStyleCopyMode && targetConnHandle) {
        if (!copiedStyle) { // COPY from connection
            const connData = connections.find(c => c.handle === targetConnHandle);
            if (connData) {
                copiedStyle = {
                    sourceId: connData.id,
                    type: 'connection',
                    data: JSON.parse(JSON.stringify(connData.styles))
                };
                copyStyleBtn.classList.add('has-style');
                setCopySource(null);
            }
        } else if (copiedStyle.type === 'connection') { // PASTE to connection
            const connData = connections.find(c => c.handle === targetConnHandle);
            if (connData) {
                const command = new window.CopyStyleCommand(connData.id, copiedStyle.data, true);
                if (window.undoRedoManager) {
                    window.undoRedoManager.execute(command);
                } else {
                    command.execute();
                }
            }
            return;
        }
    }            // --- HANDLE COPY AND PASTE OPERATIONS ---
        if (targetNodeEl) {
            const targetNodeData = nodes.find(n => n.id === targetNodeEl.id);
            if (!targetNodeData) return;

            // --- Helper Functions ---
            function copyNodeLayout(nodeData, element) {
                copiedLayout = {
                    sourceId: nodeData.id,
                    data: {
                        titlePosition: nodeData.styles.titlePosition,
                        customElements: JSON.parse(JSON.stringify(nodeData.customElements))
                    }
                };
                copyLayoutBtn.classList.add('has-style');
                setCopySource(element);
                return true;
            }

            function copyNodeStyle(nodeData, element) {
                copiedStyle = {
                    sourceId: nodeData.id,
                    type: 'node',
                    data: JSON.parse(JSON.stringify(nodeData.styles))
                };
                copyStyleBtn.classList.add('has-style');
                setCopySource(element);
                return true;
            }

            function copyNodeSize(nodeData, element) {
                copiedSize = {
                    sourceId: nodeData.id,
                    data: { 
                        width: nodeData.styles.width, 
                        height: nodeData.styles.height 
                    }
                };
                copySizeBtn.classList.add('has-style');
                setCopySource(element);
                return true;
            }

            function copyNodeContent(nodeData, element) {
                if (document.activeElement && document.activeElement.blur) {
                    document.activeElement.blur();
                }
                if (nodeData.styles.titlePosition === 'custom') {
                    copiedContent = {
                        sourceId: nodeData.id,
                        data: nodeData.customElements.map(el => ({ 
                            type: el.type, 
                            content: el.content, 
                            src: el.src 
                        }))
                    };
                    copyContentBtn.classList.add('has-style');
                    setCopySource(element);
                    return true;
                }
                return false;
            }

            function createPasteCommands(targetNodeId) {
                const commands = [];
                
                // 1. Layout Command (ZAWSZE PIERWSZY!)
                if (isLayoutCopyMode && copiedLayout) {
                    commands.push(new window.CopyLayoutCommand(targetNodeId, copiedLayout.data));
                }

                // 2. Style Command
                if (isStyleCopyMode && copiedStyle && copiedStyle.type === 'node') {
                    const styleData = {...copiedStyle.data};
                    // Jeśli kopiujemy układ, pozwól mu nadpisać titlePosition
                    if (isLayoutCopyMode && copiedLayout) {
                        delete styleData.titlePosition;
                    }
                    commands.push(new window.CopyStyleCommand(targetNodeId, styleData, false));
                }

                // 3. Size Command
                if (isSizeCopyMode && copiedSize) {
                    commands.push(new window.CopySizeCommand(targetNodeId, copiedSize.data));
                }

                // 4. Content Command
                if (isContentCopyMode && copiedContent) {
                    if (isLayoutCopyMode && copiedLayout) {
                        commands.push(new window.CopyContentCommand(targetNodeId, copiedContent.data));
                    } else {
                        const nodeData = nodes.find(n => n.id === targetNodeId);
                        if (nodeData && areLayoutsCompatible(copiedContent.data, nodeData.customElements)) {
                            commands.push(new window.CopyContentCommand(targetNodeId, copiedContent.data));
                        } else {
                            window.showToast('Nie można wkleić zawartości: układy nie są zgodne.', 'warning');
                        }
                    }
                }

                return commands;
            }

                // --- COPY PHASE ---
                const isCopyPhase = (isLayoutCopyMode && !copiedLayout) ||
                                  (isStyleCopyMode && !copiedStyle) ||
                                  (isSizeCopyMode && !copiedSize) ||
                                  (isContentCopyMode && !copiedContent);

                if (isCopyPhase) {
                    let didCopy = false;

                    // Zawsze najpierw kopiuj układ!
                    if (isLayoutCopyMode && !copiedLayout) {
                        didCopy = copyNodeLayout(targetNodeData, targetNodeEl);
                    }
                    
                    // Potem styl
                    if (isStyleCopyMode && !copiedStyle) {
                        if (copyNodeStyle(targetNodeData, targetNodeEl)) {
                            didCopy = true;
                        }
                    }
                    
                    if (isSizeCopyMode && !copiedSize) {
                        if (copyNodeSize(targetNodeData, targetNodeEl)) {
                            didCopy = true;
                        }
                    }
                    
                    if (isContentCopyMode && !copiedContent) {
                        if (copyNodeContent(targetNodeData, targetNodeEl)) {
                            didCopy = true;
                        }
                    }                if (didCopy) {
                    console.log('Copy phase completed');
                    return;
                }
            }

            // --- PASTE PHASE ---
            const isSourceNode = (
                (isStyleCopyMode && copiedStyle && copiedStyle.sourceId === targetNodeData.id) ||
                (isLayoutCopyMode && copiedLayout && copiedLayout.sourceId === targetNodeData.id) ||
                (isSizeCopyMode && copiedSize && copiedSize.sourceId === targetNodeData.id) ||
                (isContentCopyMode && copiedContent && copiedContent.sourceId === targetNodeData.id)
            );

            if (isSourceNode) {
                console.log('Skipping paste - target is source node');
                return;
            }

            // Create and execute commands
            const commands = createPasteCommands(targetNodeData.id);
            if (commands.length > 0) {
                console.log('Executing batch of', commands.length, 'commands');
                console.log('Command types:', commands.map(cmd => cmd.constructor.name));
                const batchCommand = new window.BatchCommand(commands);
                if (window.undoRedoManager) {
                    window.undoRedoManager.execute(batchCommand);
                } else {
                    batchCommand.execute();
                }

                // Nie czyścimy danych po wklejeniu - tryby pozostają aktywne
                console.log('Paste completed, modes remain active for further operations');
                console.log('Active modes:', {
                    layout: isLayoutCopyMode,
                    style: isStyleCopyMode,
                    size: isSizeCopyMode,
                    content: isContentCopyMode
                });
                console.log('Copied data preserved:', {
                    layout: copiedLayout ? 'YES' : 'NO',
                    style: copiedStyle ? 'YES' : 'NO',
                    size: copiedSize ? 'YES' : 'NO',
                    content: copiedContent ? 'YES' : 'NO'
                });
                return;
            }
        }
}

function alignNodesVertically() {
    if (selectedNodes.size < 2) return;

    // Pobierz pozycję pierwszego zaznaczonego węzła
    const firstNodeId = selectedNodes.values().next().value;
    const firstNodeEl = document.getElementById(firstNodeId);
    if (!firstNodeEl) return;

    const firstNodeLeft = parseFloat(firstNodeEl.style.left);

    // Ustaw wszystkie pozostałe zaznaczone węzły w pionie
    selectedNodes.forEach(nodeId => {
        if (nodeId === firstNodeId) return;
        const nodeEl = document.getElementById(nodeId);
        if (!nodeEl) return;

        nodeEl.style.left = `${firstNodeLeft}px`;
        updateConnectionsForNode(nodeId);
    });
}

function alignNodesHorizontally() {
    if (selectedNodes.size < 2) return;

    // Pobierz pozycję pierwszego zaznaczonego węzła
    const firstNodeId = selectedNodes.values().next().value;
    const firstNodeEl = document.getElementById(firstNodeId);
    if (!firstNodeEl) return;

    const firstNodeTop = parseFloat(firstNodeEl.style.top);

    // Ustaw wszystkie pozostałe zaznaczone węzły w poziomie
    selectedNodes.forEach(nodeId => {
        if (nodeId === firstNodeId) return;
        const nodeEl = document.getElementById(nodeId);
        if (!nodeEl) return;

        nodeEl.style.top = `${firstNodeTop}px`;
        updateConnectionsForNode(nodeId);
    });
}

function onSelectionMove(e) {
    if (!isSelecting) return;
    e.preventDefault();

    const currentX = e.clientX;
    const currentY = e.clientY;

    // Only create and show selection box if there's actual movement (more than 2 pixels)
    const deltaX = Math.abs(currentX - selectionStartPos.x);
    const deltaY = Math.abs(currentY - selectionStartPos.y);
    
    if (deltaX < 2 && deltaY < 2) return;
    
    // Create selection box only when there's actual movement
    if (!selectionBox) {
        selectionBox = document.createElement('div');
        selectionBox.className = 'selection-box';
        document.body.appendChild(selectionBox);
    }

    const left = Math.min(selectionStartPos.x, currentX);
    const top = Math.min(selectionStartPos.y, currentY);
    const width = Math.abs(currentX - selectionStartPos.x);
    const height = Math.abs(currentY - selectionStartPos.y);

    selectionBox.style.left = `${left}px`;
    selectionBox.style.top = `${top}px`;
    selectionBox.style.width = `${width}px`;
    selectionBox.style.height = `${height}px`;
}

function onSelectionEnd(e) {
    if (!isSelecting) return;
    isSelecting = false;

    // Always remove the selection box if it exists
    if (selectionBox) {
        selectionBox.remove();
        selectionBox = null;
    }

    // Only process selection if it has meaningful size (more than 3 pixels in any direction)
    // This prevents selection artifacts from simple clicks
    const selectionWidth = Math.abs(e.clientX - selectionStartPos.x);
    const selectionHeight = Math.abs(e.clientY - selectionStartPos.y);
    
    if (selectionWidth < 3 && selectionHeight < 3) {
        // This was just a click, not a drag, so don't process selection
        document.removeEventListener('mousemove', onSelectionMove);
        return;
    }

    // If we get here, it was a real drag selection
    // Note: selectionBox may not exist if there was minimal movement, so we need to recreate the rect from positions
    const left = Math.min(selectionStartPos.x, e.clientX);
    const top = Math.min(selectionStartPos.y, e.clientY);
    const width = Math.abs(e.clientX - selectionStartPos.x);
    const height = Math.abs(e.clientY - selectionStartPos.y);
    
    const selectionRect = {
        left: left,
        top: top,
        right: left + width,
        bottom: top + height
    };
    
    // Porównuj w przestrzeni ekranu: użyj boundingClientRect, aby poprawnie uwzględnić przeskalowanie/transformacje
    nodes.forEach(nodeData => {
        const nodeEl = nodeData.element;
        if (!nodeEl) return;

        const rect = nodeEl.getBoundingClientRect();
        const intersects =
            !nodeData.isLocked && // Ignore locked nodes
            rect.right > selectionRect.left &&
            rect.left < selectionRect.right &&
            rect.bottom > selectionRect.top &&
            rect.top < selectionRect.bottom;

        if (intersects) {
            if (e.shiftKey && selectedNodes.has(nodeData.id)) {
                deselectNode(nodeEl);
            } else {
                selectNode(nodeEl);
            }
        }
    });

    document.removeEventListener('mousemove', onSelectionMove);
}

function onPanMove(e) {
    if (!isPanning) return;
    panX = e.clientX - panStart.x;
    panY = e.clientY - panStart.y;
    updateView();
}
function onPanEnd() {
    isPanning = false;
    canvas.classList.remove('panning');
    document.removeEventListener('mousemove', onPanMove);
    document.removeEventListener('mouseup', onPanEnd);
}