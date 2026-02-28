// Main function for creating new nodes
window.createNode = function(x, y, initialData = null) {
    // Generate a new unique ID if not provided in initialData
    const nodeId = initialData?.id || `node-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;

    // Create node's DOM element
    const nodeElement = document.createElement('div');
    nodeElement.id = nodeId;
    nodeElement.className = 'node';
    nodeElement.style.left = `${x}px`;
    nodeElement.style.top = `${y}px`;

    // Set up the resize dot for node resizing
    const resizeDot = document.createElement('div');
    resizeDot.className = 'resize-handle';
    nodeElement.appendChild(resizeDot);

    // Add a note icon (hidden by default)
    const noteIcon = document.createElement('i');
    noteIcon.className = 'node-note-icon fa-solid fa-note-sticky';
    noteIcon.style.display = 'none';
    noteIcon.onclick = onNoteIconClick;
    nodeElement.appendChild(noteIcon);

    // Event listeners for node interactions
    nodeElement.addEventListener('mousedown', onMouseDown);
    nodeElement.addEventListener('dragover', onNodeDragOver);
    nodeElement.addEventListener('dragleave', onNodeDragLeave);
    nodeElement.addEventListener('drop', onNodeDrop);

    // Add resize handle event listener
    resizeDot.addEventListener('mousedown', onResizeHandleMouseDown);

    // Create default node data structure
    const nodeData = {
        id: nodeId,
        text: initialData?.text || 'Nowy węzeł',
        note: initialData?.note || '',
        secondaryText: initialData?.secondaryText || '',
        zIndex: initialData?.zIndex || 1000,
        styles: {
            backgroundColor: '#ffffff',
            borderColor: '#000000',
            borderWidth: 1,
            borderStyle: 'solid',
            borderRadius: 5,
            shape: 'rectangle',
            width: undefined,  // Will be set by CSS or custom value
            height: undefined, // Will be set by CSS or custom value
            titlePosition: 'default',
            backgroundType: 'color',
            backgroundImage: null,
            ...initialData?.styles
        },
        customElements: []
    };

    // Apply custom elements if provided
    if (initialData?.customElements && Array.isArray(initialData.customElements)) {
        nodeData.customElements = initialData.customElements.map(el => ({
            ...el,
            id: el.id || `custom-${nodeId}-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`
        }));
    }

    // Add text element if no custom elements
    if (nodeData.customElements.length === 0) {
        const textId = `custom-${nodeId}-${Date.now()}-text`;
        nodeData.customElements.push({
            id: textId,
            type: 'text',
            content: nodeData.text,
            isRelative: true,
            relativeX: 0,
            relativeY: 0,
            relativeWidth: 1,
            relativeHeight: 1
        });
    }

    // Store references
    nodeData.element = nodeElement;
    window.nodes.push(nodeData);

    // Create and add custom elements
    nodeData.customElements.forEach(elData => window.createCustomElementDOM(elData, nodeElement));

    // Apply styles to the node
    window.applyStylesToElement(nodeElement, nodeData);

    // Add to the viewport
    document.getElementById('viewport').appendChild(nodeElement);

    // Return the created node data
    return nodeData;
};