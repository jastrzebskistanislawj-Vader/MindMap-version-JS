// Commands are classes that encapsulate the logic for performing and undoing specific operations
// Each command must implement execute() and undo() methods

// Base Command class that other commands will extend
class Command {
    execute() {
        throw new Error('execute() must be implemented');
    }
    undo() {
        throw new Error('undo() must be implemented');
    }
}

// Command for creating a new node
class CreateNodeCommand extends Command {
    constructor(x, y, initialData = null) {
        super();
        this.x = x;
        this.y = y;
        this.initialData = initialData;
        this.createdNode = null;
    }

    execute() {
        try {
            const data = this.initialData === null ? undefined : this.initialData;
            this.createdNode = window.createNode(this.x, this.y, data);
        } catch (e) {
            console.error('CreateNodeCommand execute error', e);
            return false;
        }
        return true;
    }

    undo() {
        if (!this.createdNode) return false;
        window.deleteNodeDirect(document.getElementById(this.createdNode.id));
        return true;
    }
}

// Command for deleting a node
class DeleteNodeCommand extends Command {
    constructor(nodeElement, nodes, connections, selectedNodes) {
        super();
        this.nodeElement = nodeElement;
        this.nodeId = nodeElement.id;
        this.nodes = nodes;
        this.connections = connections;
        this.selectedNodes = selectedNodes;
        
        // Save the node's state before deletion
        const nodeData = nodes.find(n => n.id === this.nodeId);
        if (nodeData) {
            this.nodeState = {
                ...JSON.parse(JSON.stringify(nodeData)),
                x: parseFloat(nodeElement.style.left),
                y: parseFloat(nodeElement.style.top)
            };
            
            // Save connections state
            this.connectionStates = window.connections
                .filter(conn => conn.from === this.nodeId || conn.to === this.nodeId)
                .map(conn => ({
                    from: conn.from,
                    to: conn.to,
                    styles: { ...conn.styles },
                    label: conn.label
                }));
            
            // Save selection state
            this.wasSelected = selectedNodes.has(this.nodeId);
        }
    }

    execute() {
        if (!this.nodeId || !this.nodeState) return false;
        window.deleteNodeDirect(document.getElementById(this.nodeId));
        return true;
    }

    undo() {
        if (!this.nodeState) return false;

        // Recreate the node
        const newNode = window.createNode(
            this.nodeState.x,
            this.nodeState.y,
            this.nodeState
        );

        // Restore selection state if needed
        if (this.wasSelected && this.selectedNodes) {
            this.selectedNodes.add(this.nodeId);
            newNode.element.classList.add('selected');
            window.updateAlignmentButtonsVisibility();
        }

        // Restore connections
        this.connectionStates.forEach(connState => {
            const restoredConn = window.createConnection(
                document.getElementById(connState.from), 
                document.getElementById(connState.to)
            );
            // Restore connection styles
            Object.assign(restoredConn.styles, connState.styles);
            window.updateLinePosition(restoredConn);
            window.applyConnectionStyles(restoredConn);
            
            // Restore connection label if it existed
            if (connState.label) {
                window.updateConnectionLabel(restoredConn, connState.label);
            }
        });

        return true;
    }
}

// Command that groups multiple commands together as a single operation
class BatchCommand extends Command {
    constructor(commands) {
        super();
        this.commands = commands;
    }

    execute() {
        for (const command of this.commands) {
            if (!command.execute()) {
                // If any command fails, try to undo the already executed ones
                for (let i = this.commands.indexOf(command) - 1; i >= 0; i--) {
                    this.commands[i].undo();
                }
                return false;
            }
        }
        return true;
    }

    undo() {
        // Undo commands in reverse order
        for (let i = this.commands.length - 1; i >= 0; i--) {
            if (!this.commands[i].undo()) {
                // If any undo fails, try to re-execute the already undone ones
                for (let j = i + 1; j < this.commands.length; j++) {
                    this.commands[j].execute();
                }
                return false;
            }
        }
        return true;
    }

    // Zwraca liczbę komend w grupie
    getCommandCount() {
        return this.commands.length;
    }
}

// Command for moving nodes
class MoveNodeCommand extends Command {
    constructor(nodeElements, startPositions, endPositions, connections) {
        super();
        this.nodeElements = Array.isArray(nodeElements) ? nodeElements : [nodeElements];
        this.startPositions = Array.isArray(startPositions) ? startPositions : [startPositions];
        this.endPositions = Array.isArray(endPositions) ? endPositions : [endPositions];
        this.connections = [];

        // Save affected connections to update their positions
        if (connections) {
            this.nodeElements.forEach(nodeEl => {
                const nodeId = nodeEl.id;
                connections.forEach(conn => {
                    if (conn.from === nodeId || conn.to === nodeId) {
                        this.connections.push(conn);
                    }
                });
            });
        }
    }

    execute() {
        this.nodeElements.forEach((nodeEl, index) => {
            const endPos = this.endPositions[index];
            nodeEl.style.left = `${endPos.x}px`;
            nodeEl.style.top = `${endPos.y}px`;
            
            // Update node data
            const nodeData = window.nodes.find(n => n.id === nodeEl.id);
            if (nodeData) {
                nodeData.x = endPos.x;
                nodeData.y = endPos.y;

                // Update all connections for this node
                window.updateConnectionsForNode(nodeData.id);
            }
        });

        // Update connection positions from stored connections as well
        this.connections.forEach(conn => {
            window.updateLinePosition(conn);
        });

        return true;
    }

    undo() {
        this.nodeElements.forEach((nodeEl, index) => {
            const startPos = this.startPositions[index];
            nodeEl.style.left = `${startPos.x}px`;
            nodeEl.style.top = `${startPos.y}px`;
            
            // Update node data
            const nodeData = window.nodes.find(n => n.id === nodeEl.id);
            if (nodeData) {
                nodeData.x = startPos.x;
                nodeData.y = startPos.y;

                // Update all connections for this node
                window.updateConnectionsForNode(nodeData.id);
            }
        });

        // Update connection positions from stored connections as well
        this.connections.forEach(conn => {
            window.updateLinePosition(conn);
        });

        return true;
    }
}

// Command for resizing nodes
class ResizeNodeCommand extends Command {
    constructor(nodeElement, startSize, endSize) {
        super();
        this.nodeElement = nodeElement;
        this.startSize = { ...startSize };
        this.endSize = { ...endSize };
        this.customElementsStates = [];

        // Save initial custom elements state if they exist
        const nodeData = window.nodes.find(n => n.id === nodeElement.id);
        if (nodeData && nodeData.customElements) {
            this.customElementsStates = nodeData.customElements.map(el => {
                const domEl = document.getElementById(el.id);
                if (!domEl) return null;
                return {
                    id: el.id,
                    start: {
                        left: parseFloat(domEl.style.left),
                        top: parseFloat(domEl.style.top),
                        width: parseFloat(domEl.style.width),
                        height: parseFloat(domEl.style.height)
                    }
                };
            }).filter(Boolean);
        }
    }

    execute() {
        const nodeData = window.nodes.find(n => n.id === this.nodeElement.id);
        if (!nodeData) return false;

        // Apply end size
        this.nodeElement.style.width = `${this.endSize.width}px`;
        this.nodeElement.style.height = `${this.endSize.height}px`;
        nodeData.styles.width = this.endSize.width;
        nodeData.styles.height = this.endSize.height;

        // Update custom elements
        if (nodeData.customElements) {
            const currentWidth = this.endSize.width;
            const currentHeight = this.endSize.height;
            
            nodeData.customElements.forEach(customElData => {
                if (customElData.isRelative) {
                    const customEl = document.getElementById(customElData.id);
                    if (customEl) {
                        const newLeft = customElData.relativeX * currentWidth;
                        const newTop = customElData.relativeY * currentHeight;
                        const newWidth = customElData.relativeWidth * currentWidth;
                        const newHeight = customElData.relativeHeight * currentHeight;
                        
                        customEl.style.left = `${newLeft}px`;
                        customEl.style.top = `${newTop}px`;
                        customEl.style.width = `${newWidth}px`;
                        customEl.style.height = `${newHeight}px`;
                    }
                }
            });
        }

        // Update connections
        window.updateConnectionsForNode(this.nodeElement.id);
        return true;
    }

    undo() {
        const nodeData = window.nodes.find(n => n.id === this.nodeElement.id);
        if (!nodeData) return false;

        // Apply start size
        this.nodeElement.style.width = `${this.startSize.width}px`;
        this.nodeElement.style.height = `${this.startSize.height}px`;
        nodeData.styles.width = this.startSize.width;
        nodeData.styles.height = this.startSize.height;

        // Refresh layout for custom elements
        if (nodeData.customElements) {
            nodeData.customElements.forEach(customElData => {
                if (customElData.isRelative) {
                    const customEl = document.getElementById(customElData.id);
                    if (customEl) {
                        // Calculate new positions and sizes based on relative values
                        const newLeft = customElData.relativeX * this.startSize.width;
                        const newTop = customElData.relativeY * this.startSize.height;
                        const newWidth = customElData.relativeWidth * this.startSize.width;
                        const newHeight = customElData.relativeHeight * this.startSize.height;
                        
                        // Apply the new dimensions
                        customEl.style.left = `${newLeft}px`;
                        customEl.style.top = `${newTop}px`;
                        customEl.style.width = `${newWidth}px`;
                        customEl.style.height = `${newHeight}px`;

                        // Force a repaint if needed
                        customEl.style.display = 'none';
                        customEl.offsetHeight; // Force reflow
                        customEl.style.display = '';
                    }
                }
            });
        }

        // Update connections
        window.updateConnectionsForNode(this.nodeElement.id);

        // Force a layout refresh for the entire node
        this.nodeElement.style.display = 'none';
        this.nodeElement.offsetHeight; // Force reflow
        this.nodeElement.style.display = '';

        return true;
    }
}

// Command for moving a custom element inside a node
class MoveCustomElementCommand extends Command {
    constructor(nodeId, elementId, startPos, endPos) {
        super();
        this.nodeId = nodeId;
        this.elementId = elementId;
        this.startPos = { ...startPos };
        this.endPos = { ...endPos };
    }

    execute() {
        try {
            const nodeData = window.nodes.find(n => n.id === this.nodeId);
            const el = document.getElementById(this.elementId);
            if (!nodeData || !el) return false;

            el.style.left = `${this.endPos.left}px`;
            el.style.top = `${this.endPos.top}px`;

            // Update data
            const customElData = nodeData.customElements.find(c => c.id === this.elementId);
            if (customElData) {
                customElData.relativeX = parseFloat(el.style.left) / nodeData.element.offsetWidth;
                customElData.relativeY = parseFloat(el.style.top) / nodeData.element.offsetHeight;
            }

            return true;
        } catch (e) {
            console.error('MoveCustomElementCommand execute error', e);
            return false;
        }
    }

    undo() {
        try {
            const nodeData = window.nodes.find(n => n.id === this.nodeId);
            const el = document.getElementById(this.elementId);
            if (!nodeData || !el) return false;

            el.style.left = `${this.startPos.left}px`;
            el.style.top = `${this.startPos.top}px`;

            const customElData = nodeData.customElements.find(c => c.id === this.elementId);
            if (customElData) {
                customElData.relativeX = parseFloat(el.style.left) / nodeData.element.offsetWidth;
                customElData.relativeY = parseFloat(el.style.top) / nodeData.element.offsetHeight;
            }

            return true;
        } catch (e) {
            console.error('MoveCustomElementCommand undo error', e);
            return false;
        }
    }
}

// Command for resizing a custom element inside a node
class ResizeCustomElementCommand extends Command {
    constructor(nodeId, elementId, startRect, endRect) {
        super();
        this.nodeId = nodeId;
        this.elementId = elementId;
        this.startRect = { ...startRect }; // {left, top, width, height}
        this.endRect = { ...endRect };
    }

    execute() {
        try {
            const nodeData = window.nodes.find(n => n.id === this.nodeId);
            const el = document.getElementById(this.elementId);
            if (!nodeData || !el) return false;

            el.style.left = `${this.endRect.left}px`;
            el.style.top = `${this.endRect.top}px`;
            el.style.width = `${this.endRect.width}px`;
            el.style.height = `${this.endRect.height}px`;

            const customElData = nodeData.customElements.find(c => c.id === this.elementId);
            if (customElData) {
                customElData.relativeX = parseFloat(el.style.left) / nodeData.element.offsetWidth;
                customElData.relativeY = parseFloat(el.style.top) / nodeData.element.offsetHeight;
                customElData.relativeWidth = el.offsetWidth / nodeData.element.offsetWidth;
                customElData.relativeHeight = el.offsetHeight / nodeData.element.offsetHeight;
            }

            return true;
        } catch (e) {
            console.error('ResizeCustomElementCommand execute error', e);
            return false;
        }
    }

    undo() {
        try {
            const nodeData = window.nodes.find(n => n.id === this.nodeId);
            const el = document.getElementById(this.elementId);
            if (!nodeData || !el) return false;

            el.style.left = `${this.startRect.left}px`;
            el.style.top = `${this.startRect.top}px`;
            el.style.width = `${this.startRect.width}px`;
            el.style.height = `${this.startRect.height}px`;

            const customElData = nodeData.customElements.find(c => c.id === this.elementId);
            if (customElData) {
                customElData.relativeX = parseFloat(el.style.left) / nodeData.element.offsetWidth;
                customElData.relativeY = parseFloat(el.style.top) / nodeData.element.offsetHeight;
                customElData.relativeWidth = el.offsetWidth / nodeData.element.offsetWidth;
                customElData.relativeHeight = el.offsetHeight / nodeData.element.offsetHeight;
            }

            return true;
        } catch (e) {
            console.error('ResizeCustomElementCommand undo error', e);
            return false;
        }
    }
}

// Generic command for changing properties of a custom element inside a node
class ChangeCustomElementPropsCommand extends Command {
    constructor(nodeId, elementId, oldProps, newProps) {
        super();
        this.nodeId = nodeId;
        this.elementId = elementId;
        this.oldProps = JSON.parse(JSON.stringify(oldProps || {}));
        this.newProps = JSON.parse(JSON.stringify(newProps || {}));
    }

    applyProps(props) {
        const nodeData = window.nodes.find(n => n.id === this.nodeId);
        const el = document.getElementById(this.elementId);
        if (!nodeData || !el) return false;

        // Update data model
        const customElData = nodeData.customElements.find(c => c.id === this.elementId);
        if (!customElData) return false;

        // Apply flat properties (content, src, flags)
        if ('content' in props) customElData.content = props.content;
        if ('src' in props) customElData.src = props.src;
        if ('isRelative' in props) customElData.isRelative = props.isRelative;
        if ('snapToParent' in props) customElData.snapToParent = props.snapToParent;

        // Apply style-related properties
        if ('styles' in props && typeof props.styles === 'object') {
            customElData.styles = customElData.styles || {};
            Object.assign(customElData.styles, props.styles);
        }

        // Apply positional/size properties directly to DOM and update relative fields
        const parent = nodeData.element;
        if ('left' in props) el.style.left = `${props.left}px`;
        if ('top' in props) el.style.top = `${props.top}px`;
        if ('width' in props) el.style.width = `${props.width}px`;
        if ('height' in props) el.style.height = `${props.height}px`;

        // Sync relative values if parent size is available
        if (parent) {
            const pw = parent.offsetWidth || 1;
            const ph = parent.offsetHeight || 1;
            customElData.relativeX = parseFloat(el.style.left) / pw;
            customElData.relativeY = parseFloat(el.style.top) / ph;
            customElData.relativeWidth = el.offsetWidth / pw;
            customElData.relativeHeight = el.offsetHeight / ph;
        }

        // Apply DOM content/src and styles
        if ('src' in props) {
            // Prefer an <img> inside the element, otherwise set background-image
            const imgEl = el.querySelector('img');
            if (imgEl) {
                if (props.src) {
                    imgEl.src = props.src;
                } else {
                    // remove the <img> element entirely when src is cleared so placeholder can return
                    imgEl.parentNode && imgEl.parentNode.removeChild(imgEl);
                }
            } else {
                const imageUrl = props.src ? `project-asset://${props.src.replace(/\\/g, '/')}` : 'none';
                if (props.src) el.style.backgroundImage = `url('${imageUrl}')`;
                else el.style.backgroundImage = 'none';
            }

            // Remove placeholder icons/spans if any. The placeholder span in DOM may not have a class,
            // so look for a generic <span> and remove it when it looks like the drop hint.
            const placeholderIcon = el.querySelector('i.fa-image');
            if (placeholderIcon) placeholderIcon.remove();

            const anySpan = el.querySelector('span');
            if (anySpan) {
                const txt = (anySpan.textContent || '').toLowerCase();
                // Remove typical polish hint texts like "upuść" or english "drop"
                if (txt.includes('upu') || txt.includes('drop') || anySpan.attributes.length === 0) {
                    anySpan.remove();
                }
            }

            // If src was cleared (null/empty), restore placeholder so user sees the drop hint again
            if (!props.src) {
                // Only set placeholder if there is no meaningful child content (no <img>, no textarea/contenteditable)
                const hasImg = el.querySelector('img');
                const hasText = el.querySelector('textarea, [contenteditable], .custom-element-text');
                if (!hasImg && !hasText) {
                    // Create placeholder nodes but preserve any existing resize handle
                    const handle = el.querySelector('.custom-resize-handle');
                    const icon = document.createElement('i');
                    icon.className = 'fa-solid fa-image';
                    const span = document.createElement('span');
                    span.textContent = 'Upuść obraz';

                    if (handle && handle.parentNode === el) {
                        el.insertBefore(icon, handle);
                        el.insertBefore(span, handle);
                    } else {
                        el.appendChild(icon);
                        el.appendChild(span);
                    }

                    // ensure styles for placeholder are applied
                    if (typeof window.applyStylesToCustomElement === 'function') {
                        window.applyStylesToCustomElement(el, customElData.styles || {});
                    }
                }
            }

            // Ensure placeholder state is consistent with current data/DOM
            try {
                if (typeof window.ensureImagePlaceholder === 'function') window.ensureImagePlaceholder(el, customElData);
            } catch (e) {
                console.warn('ensureImagePlaceholder failed in ChangeCustomElementPropsCommand.applyProps', e);
            }
        }

        if ('content' in props) {
            // Support several possible content containers: textarea, input, contentEditable, generic span/div
            let contentApplied = false;
            // textarea or input
            const inputEl = el.querySelector('textarea.custom-element-textarea, input.custom-element-input');
            if (inputEl) {
                if (inputEl.tagName === 'TEXTAREA' || inputEl.tagName === 'INPUT') inputEl.value = props.content || '';
                else inputEl.innerHTML = props.content || '';
                contentApplied = true;
            }

            // contenteditable element
            if (!contentApplied) {
                const editable = el.querySelector('[contenteditable="true"], .custom-element-text');
                if (editable) {
                    editable.innerHTML = props.content || '';
                    contentApplied = true;
                }
            }

            // fallback: set textContent on element itself
            if (!contentApplied) {
                el.textContent = props.content || '';
            }
        }
        if (customElData.styles) {
            // Apply styles via existing helper if available
            if (typeof window.applyStylesToCustomElement === 'function') {
                window.applyStylesToCustomElement(el, customElData.styles);
            } else {
                // Minimal fallback for some common styles
                const s = customElData.styles;
                if (s.color) el.style.color = s.color;
                if (s.backgroundColor) el.style.backgroundColor = s.backgroundColor;
                if (s.borderColor) el.style.borderColor = s.borderColor;
                if (s.borderWidth !== undefined) el.style.borderWidth = `${s.borderWidth}px`;
                if (s.fontSize) el.style.fontSize = typeof s.fontSize === 'number' ? `${s.fontSize}px` : s.fontSize;
                if (s.textAlign) el.style.textAlign = s.textAlign;
            }
        }

        return true;
    }

    execute() {
        try {
            console.debug('ChangeCustomElementPropsCommand.execute', this.nodeId, this.elementId, this.newProps);
            const res = this.applyProps(this.newProps);
            console.debug('ChangeCustomElementPropsCommand.execute result', res);
            return res;
        } catch (e) {
            console.error('ChangeCustomElementPropsCommand execute error', e);
            return false;
        }
    }

    undo() {
        try {
            console.debug('ChangeCustomElementPropsCommand.undo', this.nodeId, this.elementId, this.oldProps);
            const res = this.applyProps(this.oldProps);
            console.debug('ChangeCustomElementPropsCommand.undo result', res);
            return res;
        } catch (e) {
            console.error('ChangeCustomElementPropsCommand undo error', e);
            return false;
        }
    }
}

// Command for deleting a connection
class DeleteConnectionCommand extends Command {
    constructor(connection) {
        super();
        this.connection = connection;
        this.connectionState = {
            from: connection.from,
            to: connection.to,
            styles: { ...connection.styles },
            label: connection.label
        };
    }

    execute() {
        const index = connections.findIndex(conn => conn.id === this.connection.id);
        if (index > -1) {
            if (connections[index].line) {
                connections[index].line.remove();
            }
            if (connections[index].handle) {
                connections[index].handle.remove();
            }
            if (connections[index].labelElement) {
                connections[index].labelElement.remove();
            }
            connections.splice(index, 1);
            return true;
        }
        return false;
    }

    undo() {
        const fromNode = document.getElementById(this.connectionState.from);
        const toNode = document.getElementById(this.connectionState.to);
        if (fromNode && toNode) {
            const newConnection = window.createConnection(fromNode, toNode);
            Object.assign(newConnection.styles, this.connectionState.styles);
            if (this.connectionState.label) {
                window.updateConnectionLabel(newConnection, this.connectionState.label);
            }
            window.applyConnectionStyles(newConnection);
            window.updateLinePosition(newConnection);
            return true;
        }
        return false;
    }
}

// Command for changing a node's style
class ChangeNodeStyleCommand extends Command {
    constructor(nodeData, styleProperty, oldValue, newValue) {
        super();
        this.nodeId = nodeData.id;
        this.styleProperty = styleProperty;
        this.oldValue = oldValue;
        this.newValue = newValue;
    }

    getNodeData() {
        return window.nodes.find(n => n.id === this.nodeId);
    }

    apply(value) {
        const nodeData = this.getNodeData();
        if (!nodeData) return false;

        nodeData.styles[this.styleProperty] = value;
        window.applyStylesToElement(nodeData.element, nodeData);

        if (this.styleProperty === 'shape') {
            window.updateConnectionsForNode(nodeData.id);
        }
        // If the style editor is open for this node, update it
        if (window.styleEditor && window.styleEditor.style.display === 'block' && window.currentNodeForStyle && window.currentNodeForStyle.id === this.nodeId) {
            window.updateStyleEditorUI();
        }
        return true;
    }

    execute() {
        return this.apply(this.newValue);
    }

    undo() {
        return this.apply(this.oldValue);
    }
}

// Command for paste operations
class PasteNodesCommand extends Command {
    constructor(clipboardData, pastePosition, nodes) {
        super();
        this.clipboardData = clipboardData;
        this.pastePosition = pastePosition;
        this.nodes = nodes; // ta referencja nie jest używana
        this.createdNodes = [];
        this.executed = false; // flaga wskazująca czy komenda była już wykonana
        
        console.log('PasteNodesCommand created');
    }

    execute() {
        try {
            if (this.executed) {
                console.warn('Command already executed');
                return false;
            }
            console.log('PasteNodesCommand.execute() called');
            console.log('Clipboard data:', this.clipboardData);
            console.log('Paste position:', this.pastePosition);
            
            if (!this.clipboardData || !this.clipboardData.length) {
                console.warn('No clipboard data to paste');
                return false;
            }

            // Support payloads that may include a trailing object with _connections metadata
            const rawData = Array.isArray(this.clipboardData) ? this.clipboardData : [];
            const nodesToCreate = [];
            let connectionsData = [];
            rawData.forEach(item => {
                if (item && item._connections && Array.isArray(item._connections)) {
                    connectionsData = connectionsData.concat(item._connections);
                } else if (item && !item._connections) {
                    nodesToCreate.push(item);
                }
            });

            if (!nodesToCreate.length) {
                console.warn('No node entries found in clipboard data to paste');
                return false;
            }

            // Calculate center of clipboard nodes
            let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
            nodesToCreate.forEach(node => {
                minX = Math.min(minX, node.x);
                minY = Math.min(minY, node.y);
                maxX = Math.max(maxX, node.x);
                maxY = Math.max(maxY, node.y);
            });

            console.log('Calculated bounds:', { minX, minY, maxX, maxY });

            const centerX = (minX + maxX) / 2;
            const centerY = (minY + maxY) / 2;
            const offsetX = this.pastePosition.x - centerX;
            const offsetY = this.pastePosition.y - centerY;

            console.log('Calculated offsets:', { offsetX, offsetY });

            // Create new nodes
            const usedIds = new Set(window.nodes.map(n => n.id));
            console.log('Existing node IDs:', Array.from(usedIds));
            this.createdNodes = [];
            const oldToNewId = {};

            console.log('Starting node creation process...');
            nodesToCreate.forEach((node, index) => {
                // Generate unique ID
                let newNodeId;
                let attempts = 0;
                do {
                    const timestamp = Date.now();
                    const randomPart = Math.random().toString(36).substr(2, 9);
                    const indexPart = index.toString(36);
                    newNodeId = `node-${timestamp}-${randomPart}-${indexPart}`;
                    attempts++;
                    if (attempts > 10) {
                        newNodeId = `node-fallback-${timestamp}-${Math.random()}-${index}`;
                        break;
                    }
                } while (usedIds.has(newNodeId));

                usedIds.add(newNodeId);

                const cleanNode = { ...node };
                delete cleanNode._copyTimestamp;

                const originalId = cleanNode.id;

                console.log('Creating node', index + 1, 'of', this.clipboardData.length);
                console.log('Generated new node ID:', newNodeId);

                const initialData = {
                    id: newNodeId,
                    text: cleanNode.text || '',
                    note: cleanNode.note || '',
                    secondaryText: cleanNode.secondaryText || '',
                    styles: cleanNode.styles ? JSON.parse(JSON.stringify(cleanNode.styles)) : {},
                    customElements: cleanNode.customElements ? JSON.parse(JSON.stringify(cleanNode.customElements)) : [],
                    zIndex: cleanNode.zIndex || 0
                };

                console.log('Initial data prepared:', initialData);

                // Create the node at offset position
                console.log('Creating node at position:', {
                    x: node.x + offsetX,
                    y: node.y + offsetY
                });

                const createdNode = window.createNode(
                    node.x + offsetX,
                    node.y + offsetY,
                    initialData
                );

                if (createdNode && createdNode.id) {
                    // Map original id to new generated id for connection recreation
                    if (originalId) oldToNewId[originalId] = createdNode.id;

                    // Extra safety: verify there are no duplicate IDs in window.nodes or in DOM.
                    // If a duplicate somehow exists, generate a fallback unique id and apply it to the node data and DOM element.
                    try {
                        const duplicates = window.nodes.filter(n => n.id === createdNode.id);
                        if (duplicates.length > 1) {
                            let altId;
                            let attemptsAlt = 0;
                            do {
                                const timestamp = Date.now();
                                const randomPart = Math.random().toString(36).substr(2, 9);
                                altId = `node-${timestamp}-alt-${randomPart}-${index}`;
                                attemptsAlt++;
                                if (attemptsAlt > 20) break;
                            } while (new Set(window.nodes.map(n => n.id)).has(altId) || document.getElementById(altId));

                            // Apply altId to createdNode and DOM element
                            const domEl = createdNode.element || document.getElementById(createdNode.id);
                            if (domEl) domEl.id = altId;
                            createdNode.id = altId;
                            if (createdNode.element) createdNode.element.id = altId;
                            // Update nodes array entry to reflect new id
                            const idxInNodes = window.nodes.findIndex(n => n === createdNode || n.id === createdNode.id);
                            if (idxInNodes !== -1) window.nodes[idxInNodes].id = altId;
                            // Update mapping
                            if (originalId) oldToNewId[originalId] = altId;
                            usedIds.add(altId);
                            console.warn('Duplicate node id detected after paste; assigned fallback id', altId);
                        }
                    } catch (e) {
                        console.warn('Safety-id check failed after node creation', e);
                    }

                    console.log('Node created successfully:', createdNode.id);
                    this.createdNodes.push(createdNode);
                    console.log('Current window.nodes count:', window.nodes.length);
                } else {
                    console.error('Failed to create node');
                }
            });

            // After all nodes are created, recreate connections between them if any were copied
            try {
                if (connectionsData && connectionsData.length > 0) {
                    console.log('Recreating connections for pasted nodes:', connectionsData.length);
                    const deepClone = (obj) => { try { if (typeof structuredClone === 'function') return structuredClone(obj); } catch(e) {} return JSON.parse(JSON.stringify(obj)); };
                    connectionsData.forEach(conn => {
                        const newFrom = oldToNewId[conn.from];
                        const newTo = oldToNewId[conn.to];
                        if (newFrom && newTo) {
                            const fromNode = document.getElementById(newFrom);
                            const toNode = document.getElementById(newTo);
                            if (fromNode && toNode) {
                                const newConn = window.createConnection(fromNode, toNode);
                                if (conn.styles) Object.assign(newConn.styles, deepClone(conn.styles || {}));
                                window.updateLinePosition(newConn);
                                window.applyConnectionStyles(newConn);
                                if (conn.label) window.updateConnectionLabel(newConn, conn.label);
                            }
                        }
                    });
                }
            } catch (e) {
                console.warn('Failed to recreate connections after paste', e);
            }

            // Oznacz komendę jako wykonaną
            this.executed = true;
            return true;
        } catch (error) {
            console.error('Error in PasteNodesCommand execute:', error);
            return false;
        }
    }

    undo() {
        try {
            console.log('PasteNodesCommand.undo() started');
            if (!this.createdNodes || this.createdNodes.length === 0) {
                console.warn('No nodes to undo in PasteNodesCommand');
                return true;
            }

            console.log('Attempting to remove', this.createdNodes.length, 'nodes');

            // First collect all nodes we need to delete
            const nodesToDelete = this.createdNodes
                .map(node => ({
                    element: document.getElementById(node.id),
                    node: node
                }))
                .filter(item => item.element !== null);

            console.log('Found', nodesToDelete.length, 'nodes to delete');

            // Now delete them all
            nodesToDelete.forEach(({element, node}) => {
                try {
                    console.log('Deleting node:', node.id);
                    // First remove from connections
                    if (!Array.isArray(window.connections)) {
                    console.warn('window.connections is not an array, initializing empty array');
                    window.connections = [];
                }
                const nodeConnections = window.connections.filter(
                    conn => conn.from === node.id || conn.to === node.id
                );
                nodeConnections.forEach(conn => {
                    if (conn.line) conn.line.remove();
                    if (conn.handle) conn.handle.remove();
                    if (conn.labelElement) conn.labelElement.remove();
                });
                window.connections = window.connections.filter(
                    conn => conn.from !== node.id && conn.to !== node.id
                );

                    // Remove from nodes array
                    const nodeIndex = window.nodes.findIndex(n => n.id === node.id);
                    if (nodeIndex > -1) {
                        window.nodes.splice(nodeIndex, 1);
                        console.log('Node removed from nodes array:', node.id);
                    } else {
                        console.warn('Node not found in window.nodes array:', node.id);
                    }

                    // Remove from selection if selected
                    if (window.selectedNodes && window.selectedNodes.has(node.id)) {
                        window.selectedNodes.delete(node.id);
                        if (typeof window.updateAlignmentButtonsVisibility === 'function') {
                            window.updateAlignmentButtonsVisibility();
                        }
                    }

                    // Finally remove the DOM element
                    if (element.parentNode) {
                        element.parentNode.removeChild(element);
                        console.log('Node element removed from DOM:', node.id);
                    }
                } catch (nodeError) {
                    console.error('Error deleting individual node:', node.id, nodeError);
                }
            });

            return true;
        } catch (error) {
            console.error('Error in PasteNodesCommand undo:', error);
            console.error('Error stack:', error.stack);
            return false;
        }
    }
}

// Command for cloning nodes in full copy mode
class CloneNodeCommand extends Command {
    constructor(sourceNode, position) {
        super();
        this.sourceNode = JSON.parse(JSON.stringify(sourceNode));
        this.position = position;
        this.createdNode = null;
    }

    execute() {
        try {
            console.log('CloneNodeCommand.execute() called');
            console.log('Source node:', this.sourceNode);
            console.log('Position:', this.position);

            // Create a clean copy of the node data
            const nodeData = { ...this.sourceNode };
            delete nodeData.id; // Let createNode generate a new ID
            delete nodeData.element;
            delete nodeData.connections;

            // Create the new node at specified position
            this.createdNode = window.createNode(
                this.position.x,
                this.position.y,
                nodeData
            );

            if (!this.createdNode) {
                console.error('Failed to create cloned node');
                return false;
            }

            console.log('Node cloned successfully:', this.createdNode.id);
            return true;
        } catch (error) {
            console.error('Error in CloneNodeCommand execute:', error);
            return false;
        }
    }

    undo() {
        try {
            console.log('CloneNodeCommand.undo() called for node:', this.createdNode?.id);
            
            if (!this.createdNode) {
                console.warn('No node to undo in CloneNodeCommand');
                return true;
            }

            const element = document.getElementById(this.createdNode.id);
            if (!element) {
                console.warn('Node element not found:', this.createdNode.id);
                return true;
            }

            // Remove any connections
            if (Array.isArray(window.connections)) {
                const nodeConnections = window.connections.filter(
                    conn => conn.from === this.createdNode.id || conn.to === this.createdNode.id
                );
                nodeConnections.forEach(conn => {
                    if (conn.line) conn.line.remove();
                    if (conn.handle) conn.handle.remove();
                    if (conn.labelElement) conn.labelElement.remove();
                });
                window.connections = window.connections.filter(
                    conn => conn.from !== this.createdNode.id && conn.to !== this.createdNode.id
                );
            }

            // Remove from nodes array
            const nodeIndex = window.nodes.findIndex(n => n.id === this.createdNode.id);
            if (nodeIndex > -1) {
                window.nodes.splice(nodeIndex, 1);
                console.log('Node removed from nodes array:', this.createdNode.id);
            }

            // Remove from selection if selected
            if (window.selectedNodes && window.selectedNodes.has(this.createdNode.id)) {
                window.selectedNodes.delete(this.createdNode.id);
                if (typeof window.updateAlignmentButtonsVisibility === 'function') {
                    window.updateAlignmentButtonsVisibility();
                }
            }

            // Remove the DOM element
            if (element.parentNode) {
                element.parentNode.removeChild(element);
                console.log('Node element removed from DOM:', this.createdNode.id);
            }

            return true;
        } catch (error) {
            console.error('Error in CloneNodeCommand undo:', error);
            return false;
        }
    }
}

// Command for copying styles between nodes or connections
class CopyStyleCommand extends Command {
    constructor(targetId, sourceStyles, isConnection = false) {
        super();
        this.targetId = targetId;
        this.sourceStyles = JSON.parse(JSON.stringify(sourceStyles));
        this.oldStyles = null;
        this.isConnection = isConnection;
    }

    execute() {
        try {
            console.log('CopyStyleCommand.execute() called');
            console.log('Target:', this.targetId);
            console.log('Source styles:', this.sourceStyles);

            if (this.isConnection) {
                // Handle connection style copying
                const connection = window.connections.find(c => c.id === this.targetId);
                if (!connection) return false;

                // Save old styles before changing
                this.oldStyles = JSON.parse(JSON.stringify(connection.styles || {}));

                // Apply new styles
                connection.styles = { ...this.sourceStyles };
                window.applyConnectionStyles(connection);
            } else {
                // Handle node style copying
                const nodeData = window.nodes.find(n => n.id === this.targetId);
                if (!nodeData) return false;

                // Save old styles before changing
                this.oldStyles = JSON.parse(JSON.stringify(nodeData.styles || {}));

                // For nodes, don't copy width and height when copying styles
                const { width, height, ...stylesToCopy } = this.sourceStyles;
                nodeData.styles = { ...nodeData.styles, ...stylesToCopy };

                // Apply styles to the DOM element
                const nodeElement = document.getElementById(this.targetId);
                if (nodeElement) {
                    window.applyStylesToElement(nodeElement, nodeData);
                }

                // Update connections if shape changed
                if ('shape' in stylesToCopy) {
                    window.updateConnectionsForNode(this.targetId);
                }
            }

            return true;
        } catch (error) {
            console.error('Error in CopyStyleCommand execute:', error);
            return false;
        }
    }

    undo() {
        try {
            console.log('CopyStyleCommand.undo() called');
            console.log('Restoring old styles for:', this.targetId);

            if (!this.oldStyles) {
                console.warn('No old styles to restore');
                return false;
            }

            if (this.isConnection) {
                // Restore connection styles
                const connection = window.connections.find(c => c.id === this.targetId);
                if (!connection) return false;

                connection.styles = { ...this.oldStyles };
                window.applyConnectionStyles(connection);
            } else {
                // Restore node styles
                const nodeData = window.nodes.find(n => n.id === this.targetId);
                if (!nodeData) return false;

                nodeData.styles = { ...this.oldStyles };

                // Apply restored styles to the DOM element
                const nodeElement = document.getElementById(this.targetId);
                if (nodeElement) {
                    window.applyStylesToElement(nodeElement, nodeData);
                }

                // Update connections if shape was changed
                if ('shape' in this.oldStyles) {
                    window.updateConnectionsForNode(this.targetId);
                }
            }

            return true;
        } catch (error) {
            console.error('Error in CopyStyleCommand undo:', error);
            return false;
        }
    }
}

// Command for copying layouts between nodes
class CopyLayoutCommand extends Command {
    constructor(targetId, sourceLayout) {
        super();
        this.targetId = targetId;
        this.sourceLayout = JSON.parse(JSON.stringify({
            titlePosition: sourceLayout.titlePosition,
            customElements: sourceLayout.customElements
        }));
        this.oldLayout = null;
        this._executePromise = null;
    }

    executeAsync() {
        return new Promise((resolve, reject) => {
            try {
                const result = this.execute();
                if (result) {
                    // Give the DOM a chance to update
                    setTimeout(resolve, 100);
                } else {
                    reject(new Error('Layout copy failed'));
                }
            } catch (error) {
                reject(error);
            }
        });
    }

    execute() {
        try {
            console.log('CopyLayoutCommand.execute() called');
            console.log('Target:', this.targetId);
            console.log('Source layout:', this.sourceLayout);

            const targetNode = window.nodes.find(n => n.id === this.targetId);
            if (!targetNode) {
                console.error('Target node not found:', this.targetId);
                return false;
            }

            // Save the old layout before changing
            this.oldLayout = {
                titlePosition: targetNode.styles.titlePosition,
                customElements: targetNode.customElements ? JSON.parse(JSON.stringify(targetNode.customElements)) : []
            };

            // Generate new IDs for custom elements
            const newCustomElements = this.sourceLayout.customElements.map((el, index) => ({
                ...el,
                id: `custom-${this.targetId}-${Date.now()}-${index}`,
                content: el.type === 'text' ? 'Nowy tekst' : el.content,
                src: el.type === 'image' ? null : el.src
            }));

            // Apply the new layout 
            targetNode.styles.titlePosition = this.sourceLayout.titlePosition;
            targetNode.customElements = newCustomElements;

            // Update the DOM
            const nodeElement = document.getElementById(this.targetId);
            if (nodeElement) {
                // Capture existing custom-element rects (by index) so we can preserve absolute sizes
                const existingRects = [];
                nodeElement.querySelectorAll('.custom-element').forEach((el, idx) => {
                    try {
                        existingRects[idx] = {
                            left: parseFloat(el.style.left) || el.offsetLeft || 0,
                            top: parseFloat(el.style.top) || el.offsetTop || 0,
                            width: parseFloat(el.style.width) || el.offsetWidth || 0,
                            height: parseFloat(el.style.height) || el.offsetHeight || 0
                        };
                    } catch (e) { /* ignore */ }
                });

                // Remove old custom elements
                nodeElement.querySelectorAll('.custom-element').forEach(el => el.remove());

                // Apply new styles/layout
                window.applyStylesToElement(nodeElement, targetNode);
                
                // Create new custom elements, restoring rect from existingRects by index when available
                newCustomElements.forEach((elData, idx) => {
                    if (existingRects[idx]) {
                        elData._restoredRect = existingRects[idx];
                    }
                    window.createCustomElementDOM(elData, nodeElement);
                    try {
                        const dom = document.getElementById(elData.id);
                        if (dom && typeof window.ensureImagePlaceholder === 'function') window.ensureImagePlaceholder(dom, elData);
                    } catch (e) {
                        console.warn('ensureImagePlaceholder failed in CopyLayoutCommand.execute', e);
                    }
                    if (elData._restoredRect) delete elData._restoredRect;
                });

                // Force layout refresh and update connections
                void nodeElement.offsetHeight; 
                window.updateConnectionsForNode(this.targetId);
            }

            console.log('Layout copied successfully');
            return true;
        } catch (error) {
            console.error('Error in CopyLayoutCommand execute:', error);
            return false;
        }
    }

    undo() {
        try {
            console.log('CopyLayoutCommand.undo() called');
            console.log('Restoring old layout for:', this.targetId);

            if (!this.oldLayout) {
                console.warn('No old layout to restore');
                return false;
            }

            const targetNode = window.nodes.find(n => n.id === this.targetId);
            if (!targetNode) {
                console.error('Target node not found:', this.targetId);
                return false;
            }

            // Restore the old layout
            targetNode.styles.titlePosition = this.oldLayout.titlePosition;
            targetNode.customElements = JSON.parse(JSON.stringify(this.oldLayout.customElements));

            // Update the DOM
            const nodeElement = document.getElementById(this.targetId);
            if (nodeElement) {
                // Capture existing rects so we can restore absolute sizes when recreating
                const existingRects = [];
                nodeElement.querySelectorAll('.custom-element').forEach((el, idx) => {
                    try {
                        existingRects[idx] = {
                            left: parseFloat(el.style.left) || el.offsetLeft || 0,
                            top: parseFloat(el.style.top) || el.offsetTop || 0,
                            width: parseFloat(el.style.width) || el.offsetWidth || 0,
                            height: parseFloat(el.style.height) || el.offsetHeight || 0
                        };
                    } catch (e) { /* ignore */ }
                });

                // Remove current custom elements
                nodeElement.querySelectorAll('.custom-element').forEach(el => el.remove());

                // Apply old styles/layout
                window.applyStylesToElement(nodeElement, targetNode);
                
                // Recreate old custom elements restoring rects by index when present
                this.oldLayout.customElements.forEach((elData, idx) => {
                    if (existingRects[idx]) {
                        elData._restoredRect = existingRects[idx];
                    }
                    window.createCustomElementDOM(elData, nodeElement);
                    try {
                        const dom = document.getElementById(elData.id);
                        if (dom && typeof window.ensureImagePlaceholder === 'function') window.ensureImagePlaceholder(dom, elData);
                    } catch (e) {
                        console.warn('ensureImagePlaceholder failed in CopyLayoutCommand.undo', e);
                    }
                    if (elData._restoredRect) delete elData._restoredRect;
                });

                // Force layout refresh and update connections
                void nodeElement.offsetHeight;
                window.updateConnectionsForNode(this.targetId);
            }

            console.log('Layout restored successfully');
            return true;
        } catch (error) {
            console.error('Error in CopyLayoutCommand undo:', error);
            return false;
        }
    }
}

// Command for copying content between nodes
class CopyContentCommand extends Command {
    constructor(targetId, sourceContent) {
        super();
        this.targetId = targetId;
        this.sourceContent = sourceContent.map(el => ({
            type: el.type,
            content: el.content,
            src: el.src
        }));
        this.oldContent = null;
    }

    execute() {
        try {
            console.log('CopyContentCommand.execute() called');
            console.log('Target:', this.targetId);
            
            const targetNode = window.nodes.find(n => n.id === this.targetId);
            if (!targetNode || !targetNode.customElements) {
                console.error('Target node not found or has no custom elements:', this.targetId);
                return false;
            }

            // Check layout compatibility
            if (!this.areLayoutsCompatible(this.sourceContent, targetNode.customElements)) {
                console.warn('Layouts are not compatible');
                window.showToast('Nie można wkleić zawartości: układy nie są zgodne.', 'warning');
                return false;
            }

            // Save the old content before changing
            this.oldContent = targetNode.customElements.map(el => ({
                type: el.type,
                content: el.content,
                src: el.src
            }));

            // Apply new content while preserving element IDs and positions
            targetNode.customElements.forEach((el, index) => {
                const sourceEl = this.sourceContent[index];
                if (sourceEl && el.type === sourceEl.type) {
                    if (el.type === 'text') el.content = sourceEl.content;
                    else if (el.type === 'image') el.src = sourceEl.src;
                }
            });

            // Update the DOM
            const nodeElement = document.getElementById(this.targetId);
            if (nodeElement) {
                window.applyStylesToElement(nodeElement, targetNode);
            }

            console.log('Content copied successfully');
            return true;
        } catch (error) {
            console.error('Error in CopyContentCommand execute:', error);
            return false;
        }
    }

    undo() {
        try {
            console.log('CopyContentCommand.undo() called');
            
            const targetNode = window.nodes.find(n => n.id === this.targetId);
            if (!targetNode || !targetNode.customElements || !this.oldContent) {
                return false;
            }

            // Restore old content
            targetNode.customElements.forEach((el, index) => {
                const oldEl = this.oldContent[index];
                if (oldEl && el.type === oldEl.type) {
                    if (el.type === 'text') el.content = oldEl.content;
                    else if (el.type === 'image') el.src = oldEl.src;
                }
            });

            // Update the DOM
            const nodeElement = document.getElementById(this.targetId);
            if (nodeElement) {
                window.applyStylesToElement(nodeElement, targetNode);
            }

            return true;
        } catch (error) {
            console.error('Error in CopyContentCommand undo:', error);
            return false;
        }
    }

    areLayoutsCompatible(sourceElements, targetElements) {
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
}

// Command for copying size between nodes
class CopySizeCommand extends Command {
    constructor(targetId, sourceSize) {
        super();
        this.targetId = targetId;
        this.sourceSize = {
            width: sourceSize.width,
            height: sourceSize.height
        };
        this.oldSize = null;
    }

    execute() {
        try {
            console.log('CopySizeCommand.execute() called');
            console.log('Target:', this.targetId);
            console.log('Source size:', this.sourceSize);

            const targetNode = window.nodes.find(n => n.id === this.targetId);
            if (!targetNode) {
                return false;
            }

            // Save old size before changing
            this.oldSize = {
                width: targetNode.styles.width,
                height: targetNode.styles.height
            };

            // Apply new size
            targetNode.styles.width = this.sourceSize.width;
            targetNode.styles.height = this.sourceSize.height;

            // Update the DOM
            const nodeElement = document.getElementById(this.targetId);
            if (nodeElement) {
                nodeElement.style.width = `${this.sourceSize.width}px`;
                nodeElement.style.height = `${this.sourceSize.height}px`;

                // Update custom elements if they exist
                if (targetNode.customElements) {
                    targetNode.customElements.forEach(customElData => {
                        if (customElData.isRelative) {
                            const customEl = document.getElementById(customElData.id);
                            if (customEl) {
                                const newLeft = customElData.relativeX * this.sourceSize.width;
                                const newTop = customElData.relativeY * this.sourceSize.height;
                                const newWidth = customElData.relativeWidth * this.sourceSize.width;
                                const newHeight = customElData.relativeHeight * this.sourceSize.height;

                                customEl.style.left = `${newLeft}px`;
                                customEl.style.top = `${newTop}px`;
                                customEl.style.width = `${newWidth}px`;
                                customEl.style.height = `${newHeight}px`;
                            }
                        }
                    });
                }

                // Update connections
                window.updateConnectionsForNode(this.targetId);
            }

            return true;
        } catch (error) {
            console.error('Error in CopySizeCommand execute:', error);
            return false;
        }
    }

    undo() {
        try {
            console.log('CopySizeCommand.undo() called');
            
            if (!this.oldSize) {
                return false;
            }

            const targetNode = window.nodes.find(n => n.id === this.targetId);
            if (!targetNode) {
                return false;
            }

            // Restore old size
            targetNode.styles.width = this.oldSize.width;
            targetNode.styles.height = this.oldSize.height;

            // Update the DOM
            const nodeElement = document.getElementById(this.targetId);
            if (nodeElement) {
                nodeElement.style.width = `${this.oldSize.width}px`;
                nodeElement.style.height = `${this.oldSize.height}px`;

                // Update custom elements if they exist
                if (targetNode.customElements) {
                    targetNode.customElements.forEach(customElData => {
                        if (customElData.isRelative) {
                            const customEl = document.getElementById(customElData.id);
                            if (customEl) {
                                const newLeft = customElData.relativeX * this.oldSize.width;
                                const newTop = customElData.relativeY * this.oldSize.height;
                                const newWidth = customElData.relativeWidth * this.oldSize.width;
                                const newHeight = customElData.relativeHeight * this.oldSize.height;

                                customEl.style.left = `${newLeft}px`;
                                customEl.style.top = `${newTop}px`;
                                customEl.style.width = `${newWidth}px`;
                                customEl.style.height = `${newHeight}px`;
                            }
                        }
                    });
                }

                // Update connections
                window.updateConnectionsForNode(this.targetId);
            }

            return true;
        } catch (error) {
            console.error('Error in CopySizeCommand undo:', error);
            return false;
        }
    }
}

// Export commands
window.Command = Command;
window.CreateNodeCommand = CreateNodeCommand;
window.DeleteNodeCommand = DeleteNodeCommand;
window.BatchCommand = BatchCommand;
window.MoveNodeCommand = MoveNodeCommand;
window.ResizeNodeCommand = ResizeNodeCommand;
window.DeleteConnectionCommand = DeleteConnectionCommand;
window.ChangeNodeStyleCommand = ChangeNodeStyleCommand;
window.PasteNodesCommand = PasteNodesCommand;
window.CloneNodeCommand = CloneNodeCommand;
window.CopyStyleCommand = CopyStyleCommand;
window.CopyLayoutCommand = CopyLayoutCommand;
window.CopyContentCommand = CopyContentCommand;
window.CopySizeCommand = CopySizeCommand;
window.MoveCustomElementCommand = MoveCustomElementCommand;
window.ResizeCustomElementCommand = ResizeCustomElementCommand;
window.ChangeCustomElementPropsCommand = ChangeCustomElementPropsCommand;

// Command for adding a custom element to a node
class AddCustomElementCommand extends Command {
    constructor(nodeId, elementData) {
        super();
        this.nodeId = nodeId;
        this.elementData = JSON.parse(JSON.stringify(elementData));
        this.addedElementId = this.elementData.id || `custom-${nodeId}-${Date.now()}-${Math.random().toString(36).substr(2,6)}`;
        this.elementData.id = this.addedElementId;
    }

    execute() {
        try {
            const nodeData = window.nodes.find(n => n.id === this.nodeId);
            const nodeEl = nodeData ? nodeData.element : document.getElementById(this.nodeId);
            if (!nodeData || !nodeEl) return false;

            // Add to data model
            if (!Array.isArray(nodeData.customElements)) nodeData.customElements = [];
            nodeData.customElements.push(this.elementData);

            // Create DOM
            if (typeof window.createCustomElementDOM === 'function') {
                window.createCustomElementDOM(this.elementData, nodeEl);
                // Ensure placeholder visibility matches src
                try {
                    const dom = document.getElementById(this.elementData.id);
                    if (dom && typeof window.ensureImagePlaceholder === 'function') window.ensureImagePlaceholder(dom, this.elementData);
                } catch (e) {
                    console.warn('ensureImagePlaceholder failed in AddCustomElementCommand', e);
                }
            }

            return true;
        } catch (e) {
            console.error('AddCustomElementCommand execute error', e);
            return false;
        }
    }

    undo() {
        try {
            const nodeData = window.nodes.find(n => n.id === this.nodeId);
            if (!nodeData || !Array.isArray(nodeData.customElements)) return false;
            // Remove from data
            nodeData.customElements = nodeData.customElements.filter(el => el.id !== this.addedElementId);
            // Remove DOM
            const dom = document.getElementById(this.addedElementId);
            if (dom && dom.parentNode) dom.parentNode.removeChild(dom);
            return true;
        } catch (e) {
            console.error('AddCustomElementCommand undo error', e);
            return false;
        }
    }
}

// Command for deleting a custom element from a node
class DeleteCustomElementCommand extends Command {
    constructor(nodeId, elementId) {
        super();
        this.nodeId = nodeId;
        this.elementId = elementId;
        this.savedElementState = null;
    }

    execute() {
        try {
            const nodeData = window.nodes.find(n => n.id === this.nodeId);
            if (!nodeData || !Array.isArray(nodeData.customElements)) return false;
            const idx = nodeData.customElements.findIndex(el => el.id === this.elementId);
            if (idx === -1) return false;
            this.savedElementState = JSON.parse(JSON.stringify(nodeData.customElements[idx]));

            // Remove from data
            nodeData.customElements.splice(idx, 1);

            // Remove DOM
            const dom = document.getElementById(this.elementId);
            if (dom && dom.parentNode) dom.parentNode.removeChild(dom);

            return true;
        } catch (e) {
            console.error('DeleteCustomElementCommand execute error', e);
            return false;
        }
    }

    undo() {
        try {
            if (!this.savedElementState) return false;
            const nodeData = window.nodes.find(n => n.id === this.nodeId);
            const nodeEl = nodeData ? nodeData.element : document.getElementById(this.nodeId);
            if (!nodeData || !nodeEl) return false;

            // Restore data
            nodeData.customElements = nodeData.customElements || [];
            nodeData.customElements.push(this.savedElementState);

            // Restore DOM
            if (typeof window.createCustomElementDOM === 'function') {
                window.createCustomElementDOM(this.savedElementState, nodeEl);
                try {
                    const dom = document.getElementById(this.savedElementState.id);
                    if (dom && typeof window.ensureImagePlaceholder === 'function') window.ensureImagePlaceholder(dom, this.savedElementState);
                } catch (e) {
                    console.warn('ensureImagePlaceholder failed in DeleteCustomElementCommand.undo', e);
                }
            }

            return true;
        } catch (e) {
            console.error('DeleteCustomElementCommand undo error', e);
            return false;
        }
    }
}

window.AddCustomElementCommand = AddCustomElementCommand;
window.DeleteCustomElementCommand = DeleteCustomElementCommand;