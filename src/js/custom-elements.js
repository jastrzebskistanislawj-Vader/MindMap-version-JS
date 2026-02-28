// --- Logika Drag & Drop dla komponentów układu niestandardowego ---
window.onLayoutComponentDragOver = function(e) {
    const nodeEl = e.currentTarget;
    const isFromToolbar = e.dataTransfer.types.includes('text/plain');
    const isFromSidebar = e.dataTransfer.types.includes('application/x-mindmap-layout-item');
    // Akceptuj upuszczenie z paska narzędzi lub paska bocznego TYLKO gdy węzeł jest w trybie edycji
    if ((isFromToolbar || isFromSidebar) && nodeEl.classList.contains('layout-editing')) {
        e.preventDefault();
        e.dataTransfer.dropEffect = 'copy';
        nodeEl.classList.add('layout-drop-target');
    }
}

window.onLayoutComponentDragLeave = function(e) {
    e.currentTarget.classList.remove('layout-drop-target');
}

window.onLayoutComponentDrop = function(e) {
    const nodeEl = e.currentTarget;

    e.preventDefault();
    e.stopPropagation(); // Zapobiegaj bąbelkowaniu do handlera upuszczania obrazów
    nodeEl.classList.remove('layout-drop-target');

    const nodeData = nodes.find(n => n.id === nodeEl.id);
    if (!nodeData) return;

    const sidebarComponentType = e.dataTransfer.getData('application/x-mindmap-layout-item');
    const toolbarComponentTypeRaw = e.dataTransfer.getData('text/plain');
    
    let componentType = null;
    let isFromSidebar = false;

    if (sidebarComponentType) {
        componentType = sidebarComponentType; // 'text' or 'image'
        isFromSidebar = true;
        // If drop came from sidebar, ensure node is in edit mode
        if (!nodeEl.classList.contains('layout-editing')) return;
    } else if (toolbarComponentTypeRaw && toolbarComponentTypeRaw.endsWith('-component')) {
        // This check is for the layout editor toolbar
        if (!nodeEl.classList.contains('layout-editing')) return; // Only allow from toolbar if in edit mode
        componentType = toolbarComponentTypeRaw.replace('-component', ''); // 'text' or 'image'
    }

    if (!componentType) return;

    // If the drop is from the sidebar, and the node is not already a custom layout node,
    // convert it.
    if (isFromSidebar && nodeData.styles.titlePosition !== 'custom') {
        // Conversion to custom layout allowed only in edit mode (we already enforced above)
        nodeData.styles.titlePosition = 'custom';
        nodeData.text = 'Układ niestandardowy'; // Update node title
        nodeData.customElements = []; 
        // Re-render the node to apply the custom layout mode, which hides the default text element.
        window.applyStylesToElement(nodeEl, nodeData);
    }

    const nodeRect = nodeEl.getBoundingClientRect();
    const dropX = (e.clientX - nodeRect.left) / scale;
    const dropY = (e.clientY - nodeRect.top) / scale;

    // Use client sizes (inside borders) so drops are positioned within content box
    const parentWidth = nodeEl.clientWidth;
    const parentHeight = nodeEl.clientHeight;

    let newElementData = null;

    if (componentType === 'text' || componentType === 'image') {
        newElementData = window.createCustomElementData(componentType, nodeEl.id, dropX, dropY, parentWidth, parentHeight);
    }

    if (newElementData) {
        window.addCustomElementToNode(nodeData, newElementData);
    }
}

window.createCustomElementDOM = function(elementData, parentNodeEl) {
    const newElement = document.createElement('div');
    newElement.id = elementData.id;
    newElement.className = 'custom-element';
    // position is set via CSS: .custom-element { position: absolute }
    
    // Use client sizes so element positioning is relative to content box (excluding borders)
    const parentWidth = parentNodeEl.clientWidth;
    const parentHeight = parentNodeEl.clientHeight;
    // If a temporary restored rect was provided (when re-creating DOM after style changes), prefer it
    if (elementData._restoredRect) {
        const r = elementData._restoredRect;
        newElement.style.left = `${Math.round(r.left)}px`;
        newElement.style.top = `${Math.round(r.top)}px`;
        newElement.style.width = `${Math.round(r.width)}px`;
        newElement.style.height = `${Math.round(r.height)}px`;
    } else {
        newElement.style.left = `${elementData.relativeX * parentWidth}px`;
        newElement.style.top = `${elementData.relativeY * parentHeight}px`;

        if (elementData.isRelative) {
            newElement.style.width = `${elementData.relativeWidth * parentWidth}px`;
            newElement.style.height = `${elementData.relativeHeight * parentHeight}px`;
        } else {
            newElement.style.width = `${elementData.absoluteWidth}px`;
            newElement.style.height = `${elementData.absoluteHeight}px`;
        }
    }

    newElement.style.zIndex = elementData.styles.zIndex || '10';

    if (elementData.type === 'text') {
        newElement.contentEditable = false;
        // Create a wrapper for editable text
        const textWrapper = document.createElement('div');
        textWrapper.className = 'custom-element-text';
        textWrapper.textContent = elementData.content;
        textWrapper.contentEditable = false;
        // width/height/outline/background handled by CSS (.custom-element-text)
        textWrapper.addEventListener('dblclick', (e) => {
            e.stopPropagation();
            window.enableTextEditing(e.currentTarget);
        });
        newElement.appendChild(textWrapper);
    } else if (elementData.type === 'textarea') {
        const textarea = document.createElement('textarea');
        textarea.value = elementData.content;
        // textarea layout handled by CSS (.custom-element textarea)
        newElement.appendChild(textarea);
        newElement.contentEditable = false;
        // Capture edits in textarea and record them as commands on blur
        textarea.addEventListener('focus', (ev) => {
            textarea._oldValue = textarea.value;
        });
        textarea.addEventListener('blur', (ev) => {
            const parentNode = newElement.closest('.node');
            if (!parentNode) return;
            const nodeData = nodes.find(n => n.id === parentNode.id);
            if (!nodeData) return;
            const customElData = nodeData.customElements.find(el => el.id === newElement.id);
            if (!customElData) return;
            const oldVal = textarea._oldValue || '';
            const newVal = textarea.value || '';
            if (oldVal === newVal) return;
            if (window.ChangeCustomElementPropsCommand && window.undoRedoManager) {
                const CmdCtor = window.ChangeCustomElementPropsCommand;
                const cmd = new CmdCtor(parentNode.id, newElement.id, { content: oldVal }, { content: newVal });
                window.undoRedoManager.execute(cmd);
            } else {
                customElData.content = newVal;
                if (typeof window.saveNodeData === 'function') window.saveNodeData();
            }
        });
    } else if (elementData.type === 'button') {
        const button = document.createElement('button');
        button.textContent = elementData.content;
        // button layout handled via CSS (.custom-element button)
        newElement.appendChild(button);
        newElement.contentEditable = false;
    } else if (elementData.type === 'image') {
        newElement.classList.add('image-placeholder');
        if (elementData.src) {
            if (elementData.src.startsWith('data:')) {
                newElement.style.backgroundImage = `url('${elementData.src}')`;
            } else {
                const imageUrl = `project-asset://${elementData.src.replace(/\\/g, '/')}`;
                newElement.style.backgroundImage = `url('${imageUrl}')`;
            }
        } else {
            newElement.innerHTML = `<i class="fa-solid fa-image"></i><span>Upuść obraz</span>`;
        }
        newElement.addEventListener('dragover', onCustomImageDragOver);
        newElement.addEventListener('dragleave', onCustomImageDragLeave);
        newElement.addEventListener('drop', onCustomImageDrop);
    } else if (elementData.type === 'background') {
        // Simplified background element: supports background color, background image and border settings
        newElement.classList.add('background-placeholder');
        newElement.style.width = newElement.style.width; // keep sizing handled above
        // Apply background image if provided
        if (elementData.src) {
            if (elementData.src.startsWith('data:')) {
                newElement.style.backgroundImage = `url('${elementData.src}')`;
            } else {
                const imageUrl = `project-asset://${elementData.src.replace(/\\/g, '/')}`;
                newElement.style.backgroundImage = `url('${imageUrl}')`;
            }
            // background sizing/positioning defaults are defined via CSS
        }
        // Allow dropping images onto background to set src
        newElement.addEventListener('dragover', onCustomImageDragOver);
        newElement.addEventListener('dragleave', onCustomImageDragLeave);
        newElement.addEventListener('drop', onCustomImageDrop);
    }

    // Ensure placeholder visibility is consistent with elementData.src
    if (elementData.type === 'image') {
        if (typeof window.ensureImagePlaceholder === 'function') {
            window.ensureImagePlaceholder(newElement, elementData);
        }
    }

    applyStylesToCustomElement(newElement, elementData.styles);
    newElement.addEventListener('blur', onCustomElementBlur);
    newElement.addEventListener('mousedown', onCustomElementMouseDown);

    // Create and append resize handle
    const handle = document.createElement('div');
    handle.className = 'custom-resize-handle';
    handle.dataset.handle = 'bottom-right'; // This is crucial for the resize logic
    handle.contentEditable = false;
    handle.addEventListener('mousedown', onCustomElementResizeHandleMouseDown);
    newElement.appendChild(handle);

    parentNodeEl.appendChild(newElement);
    if (elementData.type === 'text') {
        newElement.querySelector('.custom-element-text').focus();
    }
}

window.applyStylesToCustomElement = function(element, styles) {
    if (!element || !styles) return;

    // Common styles
    // box-sizing and padding for custom elements handled in CSS
    element.style.borderColor = styles.borderColor || '#ccc';
    element.style.borderWidth = styles.borderWidth !== undefined ? `${styles.borderWidth}px` : '0px';
    element.style.borderStyle = styles.borderStyle || 'none';
    element.style.zIndex = styles.zIndex || '10';

    // Type-specific styles
    if (element.classList.contains('image-placeholder')) {
        // Styles for image element
        if (element.style.backgroundImage && element.style.backgroundImage !== 'none') {
            element.style.backgroundColor = 'transparent';
        } else {
            element.style.backgroundColor = '#f0f0f0'; // Default placeholder background
        }
    } else if (element.classList.contains('background-placeholder')) {
        // Styles for background element
        // Use styles.backgroundColor and styles.backgroundOpacity if provided
        const bgColor = styles.backgroundColor || 'transparent';
        const bgOpacity = styles.backgroundOpacity !== undefined ? styles.backgroundOpacity : 1;
        element.style.backgroundColor = hexToRgba(bgColor, bgOpacity);
        if (element.style.backgroundImage && element.style.backgroundImage !== 'none') {
            element.style.backgroundSize = styles.backgroundSize || 'cover';
            element.style.backgroundPosition = styles.backgroundPosition || 'center';
            element.style.backgroundRepeat = styles.backgroundRepeat || 'no-repeat';
        }
        // Border and radius
        element.style.borderColor = styles.borderColor || element.style.borderColor || '#ccc';
        element.style.borderWidth = (styles.borderWidth !== undefined ? `${styles.borderWidth}px` : element.style.borderWidth || '0px');
        element.style.borderStyle = styles.borderStyle || element.style.borderStyle || 'none';
        element.style.borderRadius = (styles.borderRadius !== undefined ? `${styles.borderRadius}px` : element.style.borderRadius || '0px');
    } else {
        // Styles for text element
        element.style.color = styles.color || '#000000';
        element.style.fontSize = `${styles.fontSize || 14}px`;
        const bgColor = styles.backgroundColor || '#ffffff';
        const bgOpacity = styles.backgroundOpacity !== undefined ? styles.backgroundOpacity : 1;
        element.style.backgroundColor = hexToRgba(bgColor, bgOpacity);
        element.style.fontWeight = styles.fontWeight || 'normal';
        element.style.fontStyle = styles.fontStyle || 'normal';
        element.style.textDecoration = styles.textDecoration || 'none';
        element.style.textAlign = styles.textAlign || 'left';
    }
}

function hexToRgba(hex, alpha) {
    if (!/^#([A-Fa-f0-9]{3}){1,2}$/.test(hex)) {
        return hex; // Return original if not a valid hex
    }
    let c = hex.substring(1).split('');
    if (c.length === 3) {
        c = [c[0], c[0], c[1], c[1], c[2], c[2]];
    }
    c = '0x' + c.join('');
    return `rgba(${[(c>>16)&255, (c>>8)&255, c&255].join(',')},${alpha})`;
}

// Ensure image placeholder text/icon exists when there is no image, and is removed when image exists
window.ensureImagePlaceholder = function(element, customElData) {
    if (!element || !customElData) return;
    if (customElData.type !== 'image') return;

    const hasImgChild = !!element.querySelector('img');
    const hasBackground = element.style.backgroundImage && element.style.backgroundImage !== 'none';
    const hasSrc = !!customElData.src || hasImgChild || hasBackground;

    // Remove any existing placeholder nodes if we have an image
    if (hasSrc) {
        const icon = element.querySelector('i.fa-image');
        if (icon) icon.remove();
        // remove only simple placeholder spans (likely the drop hint)
        Array.from(element.querySelectorAll('span')).forEach(sp => {
            const txt = (sp.textContent || '').toLowerCase();
            if (txt.includes('upu') || txt.includes('drop')) sp.remove();
        });
        return;
    }

    // If no image, ensure placeholder exists (don't overwrite resize handle)
    const hasPlaceholder = !!element.querySelector('i.fa-image') || Array.from(element.querySelectorAll('span')).some(sp => (sp.textContent||'').toLowerCase().includes('upu'));
    if (!hasPlaceholder) {
        const handle = element.querySelector('.custom-resize-handle');
        const icon = document.createElement('i');
        icon.className = 'fa-solid fa-image';
        const span = document.createElement('span');
        span.textContent = 'Upuść obraz';
        if (handle && handle.parentNode === element) {
            element.insertBefore(icon, handle);
            element.insertBefore(span, handle);
        } else {
            element.appendChild(icon);
            element.appendChild(span);
        }
    }
}

function onCustomElementBlur(e) {
    const customEl = e.target;
    const parentNodeEl = customEl.closest('.node');
    if (!parentNodeEl) return;

    const nodeData = nodes.find(n => n.id === parentNodeEl.id);
    const customElData = nodeData?.customElements.find(el => el.id === customEl.id);

    if (customElData) {
        const newContent = customEl.textContent;
        if (window.ChangeCustomElementPropsCommand && window.undoRedoManager) {
            const oldContent = customElData.content || '';
            if (oldContent !== newContent) {
                const CmdCtor = window.ChangeCustomElementPropsCommand;
                const cmd = new CmdCtor(nodeData.id, customEl.id, { content: oldContent }, { content: newContent });
                window.undoRedoManager.execute(cmd);
            }
        } else {
            customElData.content = newContent;
            if (typeof window.saveNodeData === 'function') window.saveNodeData();
        }
    }
}

function onCustomElementMouseDown(e) {
    const parentNode = e.currentTarget.closest('.node');

    // Jeśli jesteśmy w trybie edycji układu, obsłuż przeciąganie elementu niestandardowego.
    // W tym przypadku zatrzymujemy propagację zdarzenia do samego węzła.
    if (parentNode && parentNode.classList.contains('layout-editing')) {
        e.preventDefault(); // Zapobiegaj domyślnym akcjom przeglądarki (np. zaznaczaniu tekstu)
        e.stopPropagation(); // Zatrzymaj zdarzenie, aby nie uruchomić przeciągania węzła

        activeCustomElement = e.currentTarget;

        const currentlySelected = parentNode.querySelector('.custom-element.selected');
        if (currentlySelected && currentlySelected !== activeCustomElement) {
            currentlySelected.classList.remove('selected');
        }

        // Always add selected class and show style editor when clicking on a custom element
        activeCustomElement.classList.add('selected');
        showCustomElementStyleEditor(activeCustomElement);
        
        const startX = parseFloat(activeCustomElement.style.left);
        const startY = parseFloat(activeCustomElement.style.top);
        // Store local start position for undo command
        window.customElementMoveStart = { id: activeCustomElement.id, left: startX, top: startY };

        const mouseX = (e.clientX - parentNode.getBoundingClientRect().left) / scale;
        const mouseY = (e.clientY - parentNode.getBoundingClientRect().top) / scale;
        customElementOffset.x = mouseX - startX;
        customElementOffset.y = mouseY - startY;
        document.addEventListener('mousemove', onCustomElementMouseMove);
        document.addEventListener('mouseup', onCustomElementMouseUp, { once: true });
    }
}

function onCustomElementMouseMove(e) {
    if (!activeCustomElement) return;
    e.preventDefault();
    const parentNode = activeCustomElement.closest('.node');
    if (!parentNode) return;

    // Get the node and element data
    const nodeData = nodes.find(n => n.id === parentNode.id);
    const elementData = nodeData?.customElements.find(el => el.id === activeCustomElement.id);
    if (!nodeData || !elementData) return;

    const parentRect = parentNode.getBoundingClientRect();
    // Use client sizes so movement is calculated inside the parent's content box
    const parentWidth = parentNode.clientWidth;
    const parentHeight = parentNode.clientHeight;
    const elementWidth = activeCustomElement.offsetWidth;
    const elementHeight = activeCustomElement.offsetHeight;
    const mouseX = (e.clientX - parentRect.left) / scale;
    const mouseY = (e.clientY - parentRect.top) / scale;
    let newLeft = mouseX - customElementOffset.x;
    let newTop = mouseY - customElementOffset.y;

    // Apply parent bounds only if snap is enabled for this element
    if (elementData.snapToParent) {
        // Adjust bounds so element stays inside parent's content box (clientWidth/clientHeight)
        newLeft = Math.max(0, Math.min(newLeft, parentWidth - elementWidth));
        newTop = Math.max(0, Math.min(newTop, parentHeight - elementHeight));
    }

    // Grid snapping (if enabled)
    if (isGridActive && isSnapActive) {
        const parentWorldX = parseFloat(parentNode.style.left);
        const parentWorldY = parseFloat(parentNode.style.top);
        let snappedWorldX, snappedWorldY;

        switch (snapPoint) {
            case 'center':
                snappedWorldX = window.snapToGrid(parentWorldX + newLeft + elementWidth / 2, gridX);
                snappedWorldY = window.snapToGrid(parentWorldY + newTop + elementHeight / 2, gridY);
                newLeft = snappedWorldX - parentWorldX - elementWidth / 2;
                newTop = snappedWorldY - parentWorldY - elementHeight / 2;
                break;
            case 'topRight':
                snappedWorldX = snapToGrid(parentWorldX + newLeft + elementWidth, gridX);
                snappedWorldY = snapToGrid(parentWorldY + newTop, gridY);
                newLeft = snappedWorldX - parentWorldX - elementWidth;
                newTop = snappedWorldY - parentWorldY;
                break;
            case 'topLeft':
            default:
                snappedWorldX = snapToGrid(parentWorldX + newLeft, gridX);
                snappedWorldY = snapToGrid(parentWorldY + newTop, gridY);
                newLeft = snappedWorldX - parentWorldX;
                newTop = snappedWorldY - parentWorldY;
                break;
        }
    }

    // Apply bounds only if snap to parent is enabled
    if (elementData.snapToParent) {
        newLeft = Math.max(0, Math.min(newLeft, parentWidth - elementWidth));
        newTop = Math.max(0, Math.min(newTop, parentHeight - elementHeight));
    }
    
    activeCustomElement.style.left = `${newLeft}px`;
    activeCustomElement.style.top = `${newTop}px`;
}

function onCustomElementMouseUp() {
    if (!activeCustomElement) return;
    const parentNode = activeCustomElement.closest('.node');
    if (parentNode) {
        const nodeData = nodes.find(n => n.id === parentNode.id);
        const customElData = nodeData?.customElements.find(el => el.id === activeCustomElement.id);
        if (customElData) {
            const parentWidth = parentNode.clientWidth;
            const parentHeight = parentNode.clientHeight;
            const finalLeft = parseFloat(activeCustomElement.style.left);
            const finalTop = parseFloat(activeCustomElement.style.top);
            // If we have a recorded start, create a MoveCustomElementCommand
            const start = window.customElementMoveStart && window.customElementMoveStart.id === activeCustomElement.id
                ? { left: window.customElementMoveStart.left, top: window.customElementMoveStart.top }
                : { left: finalLeft, top: finalTop };

            const end = { left: finalLeft, top: finalTop };

            // Execute as a command so undo/redo works (and will be recorded in per-node history)
            if (window.MoveCustomElementCommand && window.undoRedoManager) {
                const CmdCtor = window.MoveCustomElementCommand;
                const cmd = new CmdCtor(parentNode.id, activeCustomElement.id, start, end);
                window.undoRedoManager.execute(cmd);
            } else {
                // Fallback: update data directly
                customElData.relativeX = finalLeft / parentWidth;
                customElData.relativeY = finalTop / parentHeight;
            }
        }
    }
    // Remember id before clearing the active element reference
    const releasedCustomElementId = activeCustomElement?.id;
    document.removeEventListener('mousemove', onCustomElementMouseMove);
    // Clear stored move start only if it belongs to this element
    if (window.customElementMoveStart && window.customElementMoveStart.id === releasedCustomElementId) {
        window.customElementMoveStart = null;
    }
    activeCustomElement = null;
}

function onCustomElementResizeHandleMouseDown(e) {
    e.preventDefault();
    e.stopPropagation();
    activeResizeHandle = e.target;
    activeCustomElement = activeResizeHandle.closest('.custom-element');
    const parentNode = activeCustomElement.closest('.node');
    if (!parentNode) return;

    const parentRect = parentNode.getBoundingClientRect();

    customElementResizeStart = {
        x: parseFloat(activeCustomElement.style.left),
        y: parseFloat(activeCustomElement.style.top),
        width: activeCustomElement.offsetWidth,
        height: activeCustomElement.offsetHeight,
        mouseX: e.clientX,
        mouseY: e.clientY,
        parentRect: parentRect
    };

    document.addEventListener('mousemove', onCustomElementResizeMouseMove);
    document.addEventListener('mouseup', onCustomElementResizeMouseUp, { once: true });
}

function onCustomElementResizeMouseMove(e) {
    if (!activeResizeHandle || !activeCustomElement) return;
    e.preventDefault();

    const handleType = activeResizeHandle.dataset.handle;
    const parentNode = activeCustomElement.closest('.node');
    if (!parentNode) return;
    // Pobierz wymiary rodzica
    // Use client sizes to compute position within the parent's content box
    const parentWidth = parentNode.clientWidth;
    const parentHeight = parentNode.clientHeight;

    let dx = (e.clientX - customElementResizeStart.mouseX) / scale;
    let dy = (e.clientY - customElementResizeStart.mouseY) / scale;

    let newLeft = customElementResizeStart.x;
    let newTop = customElementResizeStart.y;
    let newWidth = customElementResizeStart.width;
    let newHeight = customElementResizeStart.height;

    if (handleType.includes('right')) { newWidth = customElementResizeStart.width + dx; }
    if (handleType.includes('bottom')) { newHeight = customElementResizeStart.height + dy; }
    if (handleType.includes('left')) {
        newWidth = customElementResizeStart.width - dx;
        newLeft = customElementResizeStart.x + dx;
    }
    if (handleType.includes('top')) {
        newHeight = customElementResizeStart.height - dy;
        newTop = customElementResizeStart.y + dy;
    }

    const minSize = 20;
    if (newWidth < minSize) {
        if (handleType.includes('left')) { newLeft -= (minSize - newWidth); }
        newWidth = minSize;
    }
    if (newHeight < minSize) {
        if (handleType.includes('top')) { newTop -= (minSize - newHeight); }
        newHeight = minSize;
    }

    // Ogranicz element do granic rodzica
    // Only apply parent bounds constraints if the element has snapToParent enabled
    const nodeData = nodes.find(n => n.id === parentNode.id);
    const elementData = nodeData?.customElements.find(el => el.id === activeCustomElement.id);
    if (elementData && elementData.snapToParent) {
        // Parent bounds are the content box 0..parentWidth / 0..parentHeight.
        // If resizing from left/top, adjust left/top and grow/shrink accordingly.
        // If resizing from right/bottom, only shrink width/height and do not force left/top.
        if (newLeft < 0) {
            if (handleType.includes('left')) {
                newWidth += newLeft; // newLeft is negative -> reduce width
                newLeft = 0;
            } else {
                const overlap = -newLeft;
                newWidth = Math.max(minSize, newWidth - overlap);
                // keep newLeft unchanged to avoid jump
            }
        }

        if (newTop < 0) {
            if (handleType.includes('top')) {
                newHeight += newTop; // newTop negative -> reduce height
                newTop = 0;
            } else {
                const overlapY = -newTop;
                newHeight = Math.max(minSize, newHeight - overlapY);
                // keep newTop unchanged
            }
        }

        if (newLeft + newWidth > parentWidth) {
            newWidth = Math.max(minSize, parentWidth - newLeft);
        }
        if (newTop + newHeight > parentHeight) {
            newHeight = Math.max(minSize, parentHeight - newTop);
        }
    }

    if (isGridActive && isSnapActive) {
        const parentWorldX = parseFloat(parentNode.style.left);
        const parentWorldY = parseFloat(parentNode.style.top);
        if (handleType.includes('right')) { newWidth = (snapToGrid(parentWorldX + newLeft + newWidth, gridX) - parentWorldX) - newLeft; }
        if (handleType.includes('bottom')) { newHeight = (snapToGrid(parentWorldY + newTop + newHeight, gridY) - parentWorldY) - newTop; }
        if (handleType.includes('left')) { const oldRight = newLeft + newWidth; newLeft = snapToGrid(parentWorldX + newLeft, gridX) - parentWorldX; newWidth = oldRight - newLeft; }
        if (handleType.includes('top')) { const oldBottom = newTop + newHeight; newTop = snapToGrid(parentWorldY + newTop, gridY) - parentWorldY; newHeight = oldBottom - newTop; }
    }

    // Round values to whole pixels to avoid subpixel jitter that can
    // make the element appear to 'jump' from parent's edge when resizing.
    let roundedLeft = Math.round(newLeft);
    let roundedTop = Math.round(newTop);
    let roundedWidth = Math.max(minSize, Math.round(newWidth));
    let roundedHeight = Math.max(minSize, Math.round(newHeight));

    // Final clamp using parent's content-box sizes to avoid a 1px gap due to rounding
    const finalParentWidth = parentNode.clientWidth;
    const finalParentHeight = parentNode.clientHeight;
    if (roundedLeft < 0) roundedLeft = 0;
    if (roundedTop < 0) roundedTop = 0;
    if (roundedLeft + roundedWidth > finalParentWidth) {
        roundedWidth = Math.max(minSize, finalParentWidth - roundedLeft);
    }
    if (roundedTop + roundedHeight > finalParentHeight) {
        // Use exact subtraction here to avoid leaving a 1px gap when rounding down
        roundedHeight = Math.max(minSize, finalParentHeight - roundedTop);
    }

    activeCustomElement.style.left = `${roundedLeft}px`;
    activeCustomElement.style.top = `${roundedTop}px`;
    activeCustomElement.style.width = `${roundedWidth}px`;
    activeCustomElement.style.height = `${roundedHeight}px`;
}

function onCustomElementResizeMouseUp() {
    if (!activeResizeHandle || !activeCustomElement) return;
    const parentNode = activeCustomElement.closest('.node');
    if (parentNode) {
        const nodeData = nodes.find(n => n.id === parentNode.id);
        const customElData = nodeData?.customElements.find(el => el.id === activeCustomElement.id);
        if (customElData) {
            // Use client sizes (content box) for consistency with move/resize math
            const parentWidth = parentNode.clientWidth || 1;
            const parentHeight = parentNode.clientHeight || 1;
            const endRect = {
                left: parseFloat(activeCustomElement.style.left),
                top: parseFloat(activeCustomElement.style.top),
                width: activeCustomElement.offsetWidth,
                height: activeCustomElement.offsetHeight
            };

            // If we have stored start rect, use it; otherwise fallback
            const startRect = (typeof customElementResizeStart === 'object' && customElementResizeStart) ? {
                left: customElementResizeStart.x,
                top: customElementResizeStart.y,
                width: customElementResizeStart.width,
                height: customElementResizeStart.height
            } : endRect;

            if (window.ResizeCustomElementCommand && window.undoRedoManager) {
                const CmdCtor = window.ResizeCustomElementCommand;
                const cmd = new CmdCtor(parentNode.id, activeCustomElement.id, startRect, endRect);
                window.undoRedoManager.execute(cmd);
            } else {
                customElData.relativeX = endRect.left / parentWidth;
                customElData.relativeY = endRect.top / parentHeight;
                customElData.relativeWidth = endRect.width / parentWidth;
                customElData.relativeHeight = endRect.height / parentHeight;
            }
        }
    }
    activeResizeHandle = null;
    document.removeEventListener('mousemove', onCustomElementResizeMouseMove);
    // Clear stored resize start
    customElementResizeStart = null;
}

// Dragging was removed for the custom element style editor (now pinned). Functions removed.

function onCustomImageDragOver(e) {
    e.preventDefault();
    e.stopPropagation();
    
    // Sprawdź typ elementu docelowego
    const imageEl = e.currentTarget;
    const parentNodeEl = imageEl.closest('.node');
    if (!parentNodeEl) return;

    const nodeData = nodes.find(n => n.id === parentNodeEl.id);
    const customElData = nodeData?.customElements.find(el => el.id === imageEl.id);
    if (!customElData || customElData.type !== 'image') return;

    // Pozwól na upuszczanie tylko plików
    if (e.dataTransfer.types.includes('Files')) {
        e.currentTarget.classList.add('drop-target');
    }
}

function onCustomImageDragLeave(e) {
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.classList.remove('drop-target');
}

function onCustomImageDrop(e) {
    e.preventDefault();
    e.stopPropagation();
    const imageEl = e.currentTarget;
    imageEl.classList.remove('drop-target');
    const parentNodeEl = imageEl.closest('.node');
    if (!parentNodeEl) return;

    const nodeData = nodes.find(n => n.id === parentNodeEl.id);
    const customElData = nodeData?.customElements.find(el => el.id === imageEl.id);
    if (!customElData || (customElData.type !== 'image' && customElData.type !== 'background')) {
        console.log('Element docelowy nie jest obrazem ani tłem');
        return;
    }

    handleDroppedImage(e, (newRelativePath) => {
        if (window.ChangeCustomElementPropsCommand && window.undoRedoManager) {
            const parentNode = imageEl.closest('.node');
            if (!parentNode) return;
            const CmdCtor = window.ChangeCustomElementPropsCommand;
            const oldProps = { src: customElData.src };
            const newProps = { src: newRelativePath };
            const cmd = new CmdCtor(parentNode.id, imageEl.id, oldProps, newProps);
            window.undoRedoManager.execute(cmd);
        } else {
            customElData.src = newRelativePath;
            const imageUrl = `project-asset://${newRelativePath.replace(/\\/g, '/')}`;
            imageEl.style.backgroundImage = `url('${imageUrl}')`;

            const placeholderIcon = imageEl.querySelector('i.fa-image');
            if (placeholderIcon) placeholderIcon.remove();
            const placeholderSpan = imageEl.querySelector('span');
            if (placeholderSpan) placeholderSpan.remove();
        }
    });
}

/**
 * Obsługuje upuszczanie obrazów, zarówno z plików lokalnych, jak i z przeglądarki.
 * @param {DragEvent} e - Zdarzenie upuszczenia.
 * @param {function(string): void} updateUI - Callback do aktualizacji UI po pomyślnym zapisie obrazu.
 */
async function handleDroppedImage(e, updateUI) {
    // Upewnij się, że funkcja odświeżania jest dostępna globalnie
    window.refreshImageView2 = window.refreshImageView2 || async function() {
        const templatesView2 = document.getElementById('templates-view-2');
        if (templatesView2 && templatesView2.classList.contains('active')) {
            await window.preloadImageList?.();
            await loadImages2();
        }
    };
    // Dozwolone rozszerzenia plików obrazów
    const allowedExtensions = ['.jpg', '.jpeg', '.png', '.gif', '.webp', '.bmp', '.svg'];
    
    const isValidImageExtension = (filename) => {
        if (!filename) return false;
        const ext = filename.toLowerCase().match(/\.[^.]+$/);
        return ext && allowedExtensions.includes(ext[0]);
    };

    const getImageUrlFromHtml = (html) => {
        const tempDiv = document.createElement('div');
        tempDiv.innerHTML = html;
        const img = tempDiv.querySelector('img');
        return img ? img.src : null;
    };

    if (!currentProjectPath) {
        if (window.showToast) {
            window.showToast('Zapisz projekt przed dodaniem obrazów', 'warning');
        } else {
            alert('Zapisz projekt przed dodaniem obrazów, aby mogły zostać poprawnie zapisane w folderze projektu.');
        }
        return;
    }

    let imageData = {};
    let originalFileName = null;

    const html = e.dataTransfer.getData('text/html');
    const imageUrl = getImageUrlFromHtml(html);
    if (imageUrl) {
        originalFileName = new URL(imageUrl).pathname.split('/').pop();
        
        // Walidacja rozszerzenia dla obrazu z HTML - bardziej elastyczna
        // Obrazy z przeglądarki często nie mają rozszerzenia w URL lub mają dziwne nazwy
        if (originalFileName && originalFileName.includes('.') && !isValidImageExtension(originalFileName)) {
            if (window.showToast) {
                window.showToast(`Nieobsługiwane rozszerzenie pliku: ${originalFileName}. Dozwolone: ${allowedExtensions.join(', ')}`, 'error');
            }
            return;
        }
        // Jeśli nie ma nazwy pliku lub rozszerzenia, spróbuj użyć domyślnej nazwy
        if (!originalFileName || !originalFileName.includes('.')) {
            originalFileName = 'image.jpg'; // Domyślna nazwa dla obrazów z przeglądarki
        }
        imageData.url = imageUrl;
    } else if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
        const file = e.dataTransfer.files[0];
        originalFileName = file.name;
        
        // Walidacja rozszerzenia dla pliku lokalnego
        if (!file.type.startsWith('image/') || !isValidImageExtension(originalFileName)) {
            if (window.showToast) {
                window.showToast(`Nieobsługiwany plik: ${originalFileName}. Dozwolone rozszerzenia: ${allowedExtensions.join(', ')}`, 'error');
            }
            return;
        }
        imageData.filePath = webUtils.getPathForFile(file);
    } else if (e.dataTransfer.types.includes('text/uri-list')) {
        // Handle direct URL drop (e.g., from address bar)
        const uri = e.dataTransfer.getData('text/uri-list');
        if (uri.startsWith('http:') || uri.startsWith('https:')) {
            originalFileName = new URL(uri).pathname.split('/').pop();
            
            // Walidacja rozszerzenia dla URL - bardziej elastyczna
            if (originalFileName && originalFileName.includes('.') && !isValidImageExtension(originalFileName)) {
                if (window.showToast) {
                    window.showToast(`Nieobsługiwane rozszerzenie w URL: ${originalFileName}. Dozwolone: ${allowedExtensions.join(', ')}`, 'error');
                }
                return;
            }
            // Jeśli nie ma nazwy pliku lub rozszerzenia, użyj domyślnej nazwy
            if (!originalFileName || !originalFileName.includes('.')) {
                originalFileName = 'image.jpg';
            }
            imageData.url = uri;
        }
    }

    if (Object.keys(imageData).length === 0) {
        console.warn('Nieobsługiwany typ upuszczonego obrazu.');
        if (window.showToast) {
            window.showToast('Nieobsługiwany typ pliku', 'warning');
        }
        return;
    }

    const relativePath = await ipcRenderer.invoke('check-and-save-image', { currentProjectPath, imageData, originalFileName });

    if (relativePath) {
        updateUI(relativePath);
        // Refresh image galleries
        if (window.refreshImageGallery) {
            window.refreshImageGallery();
        }
        
        // Refresh templates-view-2 if it's open
        const templatesView2 = document.getElementById('templates-view-2');
        if (templatesView2 && templatesView2.classList.contains('active')) {
            // Preload images first
            await preloadImageList();
            // Then update the UI
            if (typeof loadImages2 === 'function') {
                await loadImages2();
            }
        }

        if (window.showToast) {
            window.showToast(`Obraz ${originalFileName} został dodany do projektu`, 'success');
        }
    } else {
        console.warn('Failed to save image or image already exists');
        if (window.showToast) {
            window.showToast('Nie udało się zapisać obrazu', 'error');
        } else {
            alert('Nie udało się zapisać lub znaleźć obrazu.');
        }
    }
}

function createCustomElementStyleEditor() {
    customElementStyleEditor = document.createElement('div');
    customElementStyleEditor.id = 'custom-element-style-editor';
    customElementStyleEditor.className = 'style-editor pinned'; // Reuse node style panel look
    customElementStyleEditor.innerHTML = `
        <div class="style-editor-header">
            <span>Styl elementu</span>
            <span class="style-editor-close">&times;</span>
        </div>
        <div class="style-editor-content" data-section-container>
            <div data-editor-section="text" style="display: none;">
        <div class="custom-element-style-editor-toolbar">
            <button data-style="fontWeight" data-value="bold" title="Pogrubienie"><i class="fa-solid fa-bold"></i></button>
            <button data-style="fontStyle" data-value="italic" title="Kursywa"><i class="fa-solid fa-italic"></i></button>
            <button data-style="textDecoration" data-value="underline" title="Podkreślenie"><i class="fa-solid fa-underline"></i></button>
            <div class="toolbar-separator"></div>
            <button data-style="textAlign" data-value="left" title="Do lewej"><i class="fa-solid fa-align-left"></i></button>
            <button data-style="textAlign" data-value="center" title="Do środka"><i class="fa-solid fa-align-center"></i></button>
            <button data-style="textAlign" data-value="right" title="Do prawej"><i class="fa-solid fa-align-right"></i></button>
        </div>
        <div class="control-category">
            <div class="control-category-title">Tekst</div>
            <div class="custom-style-editor-row custom-style-editor-row-full-width"><label>Kolor:</label><input type="color" data-style="color"></div>
            <div class="custom-style-editor-row custom-style-editor-row-full-width"><label>Rozmiar:</label><input type="number" min="8" max="72" step="1" data-style="fontSize"></div>
        </div>
        <div class="control-category">
            <div class="control-category-title">Tło</div>
            <div class="custom-style-editor-row custom-style-editor-row-full-width"><label>Kolor:</label><input type="color" data-style="backgroundColor"></div>
            <div class="custom-style-editor-row custom-style-editor-row-full-width"><label>Krycie:</label><input type="number" min="0" max="1" step="0.05" data-style="backgroundOpacity"></div>
        </div>
        <div class="control-category">
            <div class="control-category-title">Ramka</div>
            <div class="custom-style-editor-row custom-style-editor-row-full-width"><label>Kolor:</label><input type="color" data-style="borderColor"></div>
            <div class="custom-style-editor-row custom-style-editor-row-full-width"><label>Grubość:</label><input type="number" min="0" max="15" step="1" data-style="borderWidth"></div>
            <div class="custom-style-editor-row custom-style-editor-row-full-width"><label>Styl:</label><select data-style="borderStyle">
                <option value="none">Bez ramki</option>
                <option value="solid">Ciągła</option>
                <option value="dashed">Kreskowana</option>
                <option value="dotted">Kropkowana</option>
            </select></div>
        </div>
        <div class="control-category">
            <div class="control-category-title">Wymiary</div>
            <div class="custom-style-editor-row custom-style-editor-row-full-width"><label>Szerokość:</label><input type="number" data-style="width" min="20" class="size-input"></div>
            <div class="custom-style-editor-row custom-style-editor-row-full-width"><label>Wysokość:</label><input type="number" data-style="height" min="20" class="size-input"></div>
            <div class="custom-style-editor-row custom-style-editor-row-full-width"><label>X:</label><input type="number" data-style="left"></div>
            <div class="custom-style-editor-row custom-style-editor-row-full-width"><label>Y:</label><input type="number" data-style="top"></div>
            <div class="custom-style-editor-row custom-style-editor-row-full-width"><label>Z:</label><input type="number" data-style="zIndex"></div>
        </div>
        <div class="control-category">
            <div class="control-category-title">Zachowanie</div>
            <div class="custom-style-editor-row custom-style-editor-row-full-width"><label>Rozmiar relatywny:</label><button class="toggle-btn" data-command="toggleRelative" title="Przełącz tryb rozmiaru (relatywny/absolutny)"><img src="./assets/icons/reactive-size.svg" alt="Reactive Size" class="icon-svg"></button></div>
            <div class="custom-style-editor-row custom-style-editor-row-full-width"><label>Przyciąganie:</label><button class="toggle-btn" data-command="toggleSnap" title="Przełącz przyciąganie do krawędzi elementu nadrzędnego"><i class="fa-solid fa-magnet"></i></button></div>
        </div>
    </div>
            <div data-editor-section="image" style="display: none;">
                <div class="control-category">
                    <div class="control-category-title">Ramka</div>
                    <div class="custom-style-editor-row custom-style-editor-row-full-width"><label>Kolor:</label><input type="color" data-style="borderColor"></div>
                    <div class="custom-style-editor-row custom-style-editor-row-full-width"><label>Grubość:</label><input type="number" min="0" max="15" step="1" data-style="borderWidth"></div>
                    <div class="custom-style-editor-row custom-style-editor-row-full-width"><label>Styl:</label><select data-style="borderStyle">
                        <option value="solid">Ciągła</option>
                        <option value="dashed">Kreskowana</option>
                        <option value="dotted">Kropkowana</option>
                    </select></div>
                </div>
                <div class="control-category">
                    <div class="control-category-title">Wymiary</div>
                    <div class="custom-style-editor-row custom-style-editor-row-full-width"><label>Szerokość:</label><input type="number" data-style="width" min="20" class="size-input"></div>
                    <div class="custom-style-editor-row custom-style-editor-row-full-width"><label>Wysokość:</label><input type="number" data-style="height" min="20" class="size-input"></div>
                    <div class="custom-style-editor-row custom-style-editor-row-full-width"><label>X:</label><input type="number" data-style="left"></div>
                    <div class="custom-style-editor-row custom-style-editor-row-full-width"><label>Y:</label><input type="number" data-style="top"></div>
                    <div class="custom-style-editor-row custom-style-editor-row-full-width"><label>Z:</label><input type="number" data-style="zIndex"></div>
                </div>
                <div class="control-category">
                    <div class="control-category-title">Zachowanie</div>
                    <div class="custom-style-editor-row custom-style-editor-row-full-width"><label>Rozmiar relatywny:</label><button class="toggle-btn" data-command="toggleRelative" title="Przełącz tryb rozmiaru (relatywny/absolutny)"><img src="./assets/icons/reactive-size.svg" alt="Reactive Size" class="icon-svg"></button></div>
                    <div class="custom-style-editor-row custom-style-editor-row-full-width"><label>Przyciąganie:</label><button class="toggle-btn" data-command="toggleSnap" title="Przełącz przyciąganie do krawędzi elementu nadrzędnego"><i class="fa-solid fa-magnet"></i></button></div>
                </div>
                <div class="control-category">
                    <div class="control-category-title">Operacje</div>
                    <div class="style-editor-full-width-btn" data-style-section="custom-image-remover"><button>Usuń obraz</button></div>
                </div>
            </div>
            <div data-editor-section="background" style="display: none;">
                <div class="control-category">
                    <div class="control-category-title">Tło</div>
                    <div class="custom-style-editor-row custom-style-editor-row-full-width"><label>Kolor tła:</label><input type="color" data-style="backgroundColor"></div>
                    <div class="custom-style-editor-row custom-style-editor-row-full-width"><label>Krycie:</label><input type="number" min="0" max="1" step="0.05" data-style="backgroundOpacity"></div>
                </div>
                <div class="control-category">
                    <div class="control-category-title">Ramka</div>
                    <div class="custom-style-editor-row custom-style-editor-row-full-width"><label>Kolor:</label><input type="color" data-style="borderColor"></div>
                    <div class="custom-style-editor-row custom-style-editor-row-full-width"><label>Grubość:</label><input type="number" min="0" max="15" step="1" data-style="borderWidth"></div>
                    <div class="custom-style-editor-row custom-style-editor-row-full-width"><label>Styl:</label><select data-style="borderStyle">
                        <option value="none">Bez ramki</option>
                        <option value="solid">Ciągła</option>
                        <option value="dashed">Kreskowana</option>
                        <option value="dotted">Kropkowana</option>
                    </select></div>
                    <div class="custom-style-editor-row custom-style-editor-row-full-width"><label>Zaokrąglenie:</label><input type="number" min="0" max="200" step="1" data-style="borderRadius"></div>
                </div>
                <div class="control-category">
                    <div class="control-category-title">Wymiary</div>
                    <div class="custom-style-editor-row custom-style-editor-row-full-width"><label>Szerokość:</label><input type="number" data-style="width" min="20" class="size-input"></div>
                    <div class="custom-style-editor-row custom-style-editor-row-full-width"><label>Wysokość:</label><input type="number" data-style="height" min="20" class="size-input"></div>
                    <div class="custom-style-editor-row custom-style-editor-row-full-width"><label>X:</label><input type="number" data-style="left"></div>
                    <div class="custom-style-editor-row custom-style-editor-row-full-width"><label>Y:</label><input type="number" data-style="top"></div>
                    <div class="custom-style-editor-row custom-style-editor-row-full-width"><label>Z:</label><input type="number" data-style="zIndex"></div>
                </div>
                <div class="control-category">
                    <div class="control-category-title">Zachowanie</div>
                    <div class="custom-style-editor-row custom-style-editor-row-full-width"><label>Rozmiar relatywny:</label><button class="toggle-btn" data-command="toggleRelative" title="Przełącz tryb rozmiaru (relatywny/absolutny)"><img src="./assets/icons/reactive-size.svg" alt="Reactive Size" class="icon-svg"></button></div>
                    <div class="custom-style-editor-row custom-style-editor-row-full-width"><label>Przyciąganie:</label><button class="toggle-btn" data-command="toggleSnap" title="Przełącz przyciąganie do krawędzi elementu nadrzędnego"><i class="fa-solid fa-magnet"></i></button></div>
                </div>
            </div>
            <div data-editor-section="textarea" style="display: none;">
                <div class="textarea-toolbar">
                    <button data-style="fontWeight" data-value="bold" title="Pogrubienie"><i class="fa-solid fa-bold"></i></button>
                    <button data-style="fontStyle" data-value="italic" title="Kursywa"><i class="fa-solid fa-italic"></i></button>
                    <button data-style="textDecoration" data-value="underline" title="Podkreślenie"><i class="fa-solid fa-underline"></i></button>
                    <div class="toolbar-separator"></div>
                    <button data-style="textAlign" data-value="left" title="Do lewej"><i class="fa-solid fa-align-left"></i></button>
                    <button data-style="textAlign" data-value="center" title="Do środka"><i class="fa-solid fa-align-center"></i></button>
                    <button data-style="textAlign" data-value="right" title="Do prawej"><i class="fa-solid fa-align-right"></i></button>
                    <button data-style="textAlign" data-value="justify" title="Wyjustuj"><i class="fa-solid fa-align-justify"></i></button>
                    <div class="toolbar-separator"></div>
                    <button data-command="insertImage" title="Wstaw obraz"><i class="fa-solid fa-image"></i></button>
                </div>
                <div class="control-category">
                    <div class="control-category-title">Tekst</div>
                    <div class="custom-style-editor-row"><label>Rozmiar:</label><input type="number" min="8" max="24" step="1" data-style="fontSize"></div>
                    <div class="custom-style-editor-row"><label>Czcionka:</label><select data-style="fontFamily">
                        <option value="Arial, sans-serif">Arial</option>
                        <option value="'Times New Roman', serif">Times New Roman</option>
                        <option value="'Courier New', monospace">Courier New</option>
                        <option value="Georgia, serif">Georgia</option>
                        <option value="Verdana, sans-serif">Verdana</option>
                        <option value="'Trebuchet MS', sans-serif">Trebuchet MS</option>
                    </select></div>
                    <div class="custom-style-editor-row"><label>Wysokość linii:</label><input type="number" min="1" max="3" step="0.1" data-style="lineHeight"></div>
                    <div class="custom-style-editor-row"><label>Kolor:</label><input type="color" data-style="color"></div>
                </div>
                <div class="control-category">
                    <div class="control-category-title">Tło</div>
                    <div class="custom-style-editor-row"><label>Kolor:</label><input type="color" data-style="backgroundColor"></div>
                    <div class="custom-style-editor-row"><label>Krycie:</label><input type="number" min="0" max="1" step="0.05" data-style="backgroundOpacity"></div>
                </div>
                <div class="control-category">
                    <div class="control-category-title">Ramka</div>
                    <div class="custom-style-editor-row"><label>Kolor:</label><input type="color" data-style="borderColor"></div>
                    <div class="custom-style-editor-row"><label>Grubość:</label><input type="number" min="0" max="15" step="1" data-style="borderWidth"></div>
                    <div class="custom-style-editor-row"><label>Styl:</label><select data-style="borderStyle">
                        <option value="none">Brak</option>
                        <option value="solid">Ciągła</option>
                        <option value="dashed">Kreskowana</option>
                        <option value="dotted">Kropkowana</option>
                        <option value="double">Podwójna</option>
                    </select></div>
                    <div class="custom-style-editor-row"><label>Zaokrąglenie:</label><input type="number" min="0" max="20" step="1" data-style="borderRadius"></div>
                </div>
                <div class="control-category">
                    <div class="control-category-title">Odstępy</div>
                    <div class="custom-style-editor-row"><label>Padding:</label><input type="number" min="0" max="20" step="1" data-style="padding"></div>
                </div>
                <div class="control-category">
                    <div class="control-category-title">Wymiary</div>
                    <div class="custom-style-editor-row"><label>Szerokość:</label><input type="number" data-style="width" min="20" class="size-input"></div>
                    <div class="custom-style-editor-row"><label>Wysokość:</label><input type="number" data-style="height" min="20" class="size-input"></div>
                    <div class="custom-style-editor-row"><label>X:</label><input type="number" data-style="left"></div>
                    <div class="custom-style-editor-row"><label>Y:</label><input type="number" data-style="top"></div>
                    <div class="custom-style-editor-row"><label>Z:</label><input type="number" data-style="zIndex"></div>
                </div>
                <div class="control-category">
                    <div class="control-category-title">Zachowanie</div>
                    <div class="custom-style-editor-row"><label>Rozmiar relatywny:</label><button class="toggle-btn" data-command="toggleRelative" title="Przełącz tryb rozmiaru (relatywny/absolutny)"><img src="./assets/icons/reactive-size.svg" alt="Reactive Size" class="icon-svg"></button></div>
                </div>
            </div>
            <div data-editor-section="button" style="display: none;">
                <div class="control-category">
                    <div class="control-category-title">Tekst</div>
                    <div class="custom-style-editor-row"><label>Kolor:</label><input type="color" data-style="color"></div>
                </div>
                <div class="control-category">
                    <div class="control-category-title">Tło</div>
                    <div class="custom-style-editor-row"><label>Kolor:</label><input type="color" data-style="backgroundColor"></div>
                    <div class="custom-style-editor-row"><label>Krycie:</label><input type="number" min="0" max="1" step="0.05" data-style="backgroundOpacity"></div>
                </div>
                <div class="control-category">
                    <div class="control-category-title">Ramka</div>
                    <div class="custom-style-editor-row"><label>Kolor:</label><input type="color" data-style="borderColor"></div>
                    <div class="custom-style-editor-row"><label>Grubość:</label><input type="number" min="0" max="15" step="1" data-style="borderWidth"></div>
                    <div class="custom-style-editor-row"><label>Styl:</label><select data-style="borderStyle">
                        <option value="solid">Ciągła</option>
                        <option value="dashed">Kreskowana</option>
                        <option value="dotted">Kropkowana</option>
                    </select></div>
                    <div class="custom-style-editor-row"><label>Zaokrąglenie:</label><input type="number" min="0" max="50" step="1" data-style="borderRadius"></div>
                </div>
                <div class="control-category">
                    <div class="control-category-title">Wymiary</div>
                    <div class="custom-style-editor-row"><label>Szerokość:</label><input type="number" data-style="width" min="20" class="size-input"></div>
                    <div class="custom-style-editor-row"><label>Wysokość:</label><input type="number" data-style="height" min="20" class="size-input"></div>
                    <div class="custom-style-editor-row"><label>X:</label><input type="number" data-style="left"></div>
                    <div class="custom-style-editor-row"><label>Y:</label><input type="number" data-style="top"></div>
                    <div class="custom-style-editor-row"><label>Z:</label><input type="number" data-style="zIndex"></div>
                </div>
                <div class="control-category">
                    <div class="control-category-title">Zachowanie</div>
                    <div class="custom-style-editor-row"><label>Rozmiar relatywny:</label><button class="toggle-btn" data-command="toggleRelative" title="Przełącz tryb rozmiaru (relatywny/absolutny)"><img src="./assets/icons/reactive-size.svg" alt="Reactive Size" class="icon-svg"></button></div>
                </div>
            </div>
        </div>
    `;
    document.body.appendChild(customElementStyleEditor);
    // Apply pinned panel layout to match node style editor
    if (typeof window.applyPinnedPanelLayout === 'function') window.applyPinnedPanelLayout(customElementStyleEditor);
    // Keep consistent behavior with node style editor (allow scrolling)
    customElementStyleEditor.style.overflow = 'auto';

    const header = customElementStyleEditor.querySelector('.style-editor-header');
    const closeBtn = customElementStyleEditor.querySelector('.style-editor-close');

    closeBtn.onclick = () => hideCustomElementStyleEditor();

    // Make the custom element editor pinned (same as node style). We do not allow dragging anymore.
    header.style.cursor = 'default';

    customElementStyleEditor.querySelectorAll('.style-editor-content input, .style-editor-content select').forEach(input => {
        input.addEventListener('input', applyCustomElementStyle);
    });

    customElementStyleEditor.querySelectorAll('.custom-element-style-editor-toolbar button').forEach(button => {
        button.addEventListener('click', applyCustomElementToolbarStyle);
    });

    // Add event listeners for the snap toggle buttons
    customElementStyleEditor.querySelectorAll('[data-command="toggleSnap"]').forEach(button => {
        button.addEventListener('click', () => {
            if (!activeStyledCustomElement) return;
            const elementData = activeStyledCustomElement;
            const elementDOM = document.getElementById(elementData.id);
            if (!elementDOM) return;
            const parentNode = elementDOM.closest('.node');
            if (!parentNode) return;
            const nodeId = parentNode.id;
            const elementId = elementDOM.id;

            const oldProps = { snapToParent: !!elementData.snapToParent };
            const newSnap = !elementData.snapToParent;
            const newProps = { snapToParent: newSnap };

            // If enabling snap, precompute bounded position
            if (newSnap) {
                const parentWidth = parentNode.offsetWidth;
                const parentHeight = parentNode.offsetHeight;
                const elementWidth = elementDOM.offsetWidth;
                const elementHeight = elementDOM.offsetHeight;

                const currentLeft = parseFloat(elementDOM.style.left) || 0;
                const currentTop = parseFloat(elementDOM.style.top) || 0;

                const boundedLeft = Math.max(0, Math.min(currentLeft, parentWidth - elementWidth));
                const boundedTop = Math.max(0, Math.min(currentTop, parentHeight - elementHeight));

                // Include positional corrections in newProps
                newProps.left = boundedLeft;
                newProps.top = boundedTop;

                // If global grid snapping is active, also snap to grid according to current snapPoint
                if (typeof isGridActive !== 'undefined' && isGridActive && typeof isSnapActive !== 'undefined' && isSnapActive) {
                    const parentWorldX = parseFloat(parentNode.style.left) || 0;
                    const parentWorldY = parseFloat(parentNode.style.top) || 0;
                    let snappedWorldX, snappedWorldY;
                    switch (snapPoint) {
                        case 'center':
                            snappedWorldX = window.snapToGrid(parentWorldX + newProps.left + elementWidth / 2, gridX);
                            snappedWorldY = window.snapToGrid(parentWorldY + newProps.top + elementHeight / 2, gridY);
                            newProps.left = snappedWorldX - parentWorldX - elementWidth / 2;
                            newProps.top = snappedWorldY - parentWorldY - elementHeight / 2;
                            break;
                        case 'topRight':
                            snappedWorldX = window.snapToGrid(parentWorldX + newProps.left + elementWidth, gridX);
                            snappedWorldY = window.snapToGrid(parentWorldY + newProps.top, gridY);
                            newProps.left = snappedWorldX - parentWorldX - elementWidth;
                            newProps.top = snappedWorldY - parentWorldY;
                            break;
                        case 'topLeft':
                        default:
                            snappedWorldX = window.snapToGrid(parentWorldX + newProps.left, gridX);
                            snappedWorldY = window.snapToGrid(parentWorldY + newProps.top, gridY);
                            newProps.left = snappedWorldX - parentWorldX;
                            newProps.top = snappedWorldY - parentWorldY;
                            break;
                    }
                    // Ensure within bounds after snapping
                    newProps.left = Math.max(0, Math.min(newProps.left, parentWidth - elementWidth));
                    newProps.top = Math.max(0, Math.min(newProps.top, parentHeight - elementHeight));
                }
            }

            if (window.ChangeCustomElementPropsCommand && window.undoRedoManager) {
                const CmdCtor = window.ChangeCustomElementPropsCommand;
                const cmd = new CmdCtor(nodeId, elementId, oldProps, newProps);
                window.undoRedoManager.execute(cmd);
            } else {
                elementData.snapToParent = newSnap;
                if (newProps.left !== undefined) {
                    elementDOM.style.left = `${newProps.left}px`;
                    elementData.relativeX = newProps.left / parentNode.offsetWidth;
                }
                if (newProps.top !== undefined) {
                    elementDOM.style.top = `${newProps.top}px`;
                    elementData.relativeY = newProps.top / parentNode.offsetHeight;
                }
            }

            updateCustomElementStyleEditorUI();
        });
    });
    
    // Add event listeners for textarea toolbar
    customElementStyleEditor.querySelectorAll('.textarea-toolbar button').forEach(button => {
        button.addEventListener('click', applyCustomElementToolbarStyle);
    });

    customElementStyleEditor.querySelector('[data-style-section="custom-image-remover"] button').addEventListener('click', () => {
        if (!activeStyledCustomElement || activeStyledCustomElement.type !== 'image') return;
        const elementDOM = document.getElementById(activeStyledCustomElement.id);
        const parentNode = elementDOM ? elementDOM.closest('.node') : null;
        if (window.ChangeCustomElementPropsCommand && window.undoRedoManager && parentNode) {
            const CmdCtor = window.ChangeCustomElementPropsCommand;
            const oldProps = { src: activeStyledCustomElement.src };
            const newProps = { src: null };
            const cmd = new CmdCtor(parentNode.id, activeStyledCustomElement.id, oldProps, newProps);
            window.undoRedoManager.execute(cmd);
        } else {
            activeStyledCustomElement.src = null;
            if (elementDOM) {
                elementDOM.style.backgroundImage = 'none';
                elementDOM.innerHTML = `<i class="fa-solid fa-image"></i><span>Upuść obraz</span>`;
                applyStylesToCustomElement(elementDOM, activeStyledCustomElement.styles);
            }
            updateCustomElementStyleEditorUI();
        }
    });
}

function applyCustomElementStyle(e) {
    if (!activeStyledCustomElement) return;

    const styleProperty = e.target.dataset.style;
    let value = e.target.type === 'range' || e.target.type === 'number' ? parseFloat(e.target.value) : e.target.value;
    const elementDOM = document.getElementById(activeStyledCustomElement.id);
    if (!elementDOM) return;

    const parentNode = elementDOM.closest('.node');
    if (!parentNode) return;

    // Build old/new props and execute as a command so undo/redo works per-node
    const nodeId = parentNode.id;
    const elementId = elementDOM.id;

    const oldProps = {};
    const newProps = {};

    if (styleProperty === 'width' || styleProperty === 'height') {
        const numValue = parseFloat(value);
        if (isNaN(numValue) || numValue < 20) return; // simple validation
        if (styleProperty === 'width') {
            oldProps.width = elementDOM.offsetWidth;
            newProps.width = numValue;
        } else {
            oldProps.height = elementDOM.offsetHeight;
            newProps.height = numValue;
        }
    } else if (styleProperty === 'left' || styleProperty === 'top') {
        const numValue = parseFloat(value);
        if (isNaN(numValue)) return;
        if (styleProperty === 'left') {
            oldProps.left = parseFloat(elementDOM.style.left) || 0;
            newProps.left = numValue;
        } else {
            oldProps.top = parseFloat(elementDOM.style.top) || 0;
            newProps.top = numValue;
        }
    } else if (styleProperty === 'zIndex') {
        const numValue = parseInt(value, 10);
        if (isNaN(numValue)) return;
        oldProps.styles = Object.assign({}, activeStyledCustomElement.styles || {});
        newProps.styles = Object.assign({}, activeStyledCustomElement.styles || {}, { zIndex: numValue });
    } else {
        oldProps.styles = Object.assign({}, activeStyledCustomElement.styles || {});
        newProps.styles = Object.assign({}, activeStyledCustomElement.styles || {});
        newProps.styles[styleProperty] = value;
    }

    if (Object.keys(newProps).length === 0) return;

    if (window.ChangeCustomElementPropsCommand && window.undoRedoManager) {
        const CmdCtor = window.ChangeCustomElementPropsCommand;
        const cmd = new CmdCtor(nodeId, elementId, oldProps, newProps);
        window.undoRedoManager.execute(cmd);
    } else {
        // Fallback to original behaviour
        if (newProps.left !== undefined) elementDOM.style.left = `${newProps.left}px`;
        if (newProps.top !== undefined) elementDOM.style.top = `${newProps.top}px`;
        if (newProps.width !== undefined) elementDOM.style.width = `${newProps.width}px`;
        if (newProps.height !== undefined) elementDOM.style.height = `${newProps.height}px`;
        if (newProps.styles) {
            Object.assign(activeStyledCustomElement.styles, newProps.styles);
            applyStylesToCustomElement(elementDOM, activeStyledCustomElement.styles);
        }
    }
}

function applyCustomElementToolbarStyle(e) {
    if (!activeStyledCustomElement) return;
    const button = e.currentTarget;
    const command = button.dataset.command;
    const styleProperty = button.dataset.style;
    const value = button.dataset.value;

    // Obsługa polecenia wstawiania obrazu
    if (command === 'insertImage') {
        insertImageIntoTextarea();
        return;
    }

    const styles = activeStyledCustomElement.styles;
    // Prepare props for command
    const elementDOM = document.getElementById(activeStyledCustomElement.id);
    if (!elementDOM) return;
    const parentNode = elementDOM.closest('.node');
    if (!parentNode) return;

    const nodeId = parentNode.id;
    const elementId = elementDOM.id;

    const oldStyles = Object.assign({}, activeStyledCustomElement.styles || {});
    const newStyles = Object.assign({}, oldStyles);

    if (styleProperty === 'textAlign') {
        newStyles[styleProperty] = value;
    } else {
        const normalValue = styleProperty === 'fontWeight' ? 'normal' : (styleProperty === 'fontStyle' ? 'normal' : 'none');
        newStyles[styleProperty] = oldStyles[styleProperty] === value ? normalValue : value;
    }

    const oldProps = { styles: oldStyles };
    const newProps = { styles: newStyles };

    if (window.ChangeCustomElementPropsCommand && window.undoRedoManager) {
        const CmdCtor = window.ChangeCustomElementPropsCommand;
        const cmd = new CmdCtor(nodeId, elementId, oldProps, newProps);
        window.undoRedoManager.execute(cmd);
    } else {
        activeStyledCustomElement.styles = newStyles;
        applyStylesToCustomElement(elementDOM, newStyles);
        updateCustomElementStyleEditorUI();
    }
}

// Funkcja do wstawiania obrazów do edytora tekstowego
function insertImageIntoTextarea() {
    if (!activeStyledCustomElement || activeStyledCustomElement.type !== 'textarea') return;
    
    // Tworzymy input typu file do wyboru obrazu
    const fileInput = document.createElement('input');
    fileInput.type = 'file';
    fileInput.accept = 'image/*';
    fileInput.style.display = 'none';
    
    fileInput.onchange = async (e) => {
        const file = e.target.files[0];
        if (!file) return;
        
        // Sprawdzamy czy plik jest obrazem
        if (!file.type.startsWith('image/')) {
            alert('Proszę wybrać plik graficzny.');
            return;
        }
        
        try {
            // Pobieramy aktualną ścieżkę projektu
            const currentProjectPath = window.currentProjectPath;
            if (!currentProjectPath) {
                alert('Proszę najpierw otworzyć lub utworzyć projekt.');
                return;
            }
            
            // Zapisujemy obraz w folderze projektu
            const relativePath = await ipcRenderer.invoke('check-and-save-image', { 
                currentProjectPath, 
                imageData: { filePath: file.path }, 
                originalFileName: file.name 
            });
            
            if (relativePath) {
                // Wstawiamy tag obrazu do edytora tekstowego
                const textarea = document.querySelector(`#${activeStyledCustomElement.id} .custom-element-textarea`);
                if (textarea) {
                    const imgTag = `<img src="project-asset://${encodeURIComponent(currentProjectPath.split('\\').pop())}/${relativePath}" alt="Obraz" style="max-width: 100%; height: auto;">`;
                    insertTextAtCursor(textarea, imgTag);
                    
                    // Odśwież galerię obrazków w nowym widoku
                    if (window.refreshImageView2) {
                        window.refreshImageView2();
                    }

                    // Update model via command so this change is undoable
                    const parentNode = textarea ? textarea.closest('.node') : null;
                    if (parentNode && window.ChangeCustomElementPropsCommand && window.undoRedoManager) {
                        const nodeId = parentNode.id;
                        const elementId = activeStyledCustomElement.id;
                        const oldProps = { content: activeStyledCustomElement.content };
                        const newContent = textarea.innerHTML;
                        const newProps = { content: newContent };
                        const CmdCtor = window.ChangeCustomElementPropsCommand;
                        const cmd = new CmdCtor(nodeId, elementId, oldProps, newProps);
                        window.undoRedoManager.execute(cmd);
                    } else {
                        activeStyledCustomElement.content = textarea.innerHTML;
                    }
                }
            }
        } catch (error) {
            console.error('Błąd podczas wstawiania obrazu:', error);
            alert('Wystąpił błąd podczas wstawiania obrazu.');
        }
    };
    
    document.body.appendChild(fileInput);
    fileInput.click();
    document.body.removeChild(fileInput);
}

// Funkcja pomocnicza do wstawiania tekstu w pozycji kursora
function insertTextAtCursor(element, text) {
    const selection = window.getSelection();
    if (selection.rangeCount > 0) {
        const range = selection.getRangeAt(0);
        range.deleteContents();
        const textNode = document.createTextNode(text);
        range.insertNode(textNode);
        
        // Ustawiamy kursor po wstawionym tekście
        range.setStartAfter(textNode);
        range.setEndAfter(textNode);
        selection.removeAllRanges();
        selection.addRange(range);
    } else {
        // Jeśli nie ma zaznaczenia, dodajemy na końcu
        element.innerHTML += text;
    }
}

function showCustomElementStyleEditor(element) {
    if (!customElementStyleEditor) return;

    const parentNode = element.closest('.node');
    if (!parentNode) return;

    const nodeData = nodes.find(n => n.id === parentNode.id);
    const elementData = nodeData?.customElements.find(el => el.id === element.id);
    if (!elementData) return;

    activeStyledCustomElement = elementData;

    const textEditorSection = customElementStyleEditor.querySelector('[data-editor-section="text"]');
    const imageEditorSection = customElementStyleEditor.querySelector('[data-editor-section="image"]');
    const backgroundEditorSection = customElementStyleEditor.querySelector('[data-editor-section="background"]');
    const textareaEditorSection = customElementStyleEditor.querySelector('[data-editor-section="textarea"]');
    const buttonEditorSection = customElementStyleEditor.querySelector('[data-editor-section="button"]');

    // Hide all sections first
    textEditorSection.style.display = 'none';
    imageEditorSection.style.display = 'none';
    textareaEditorSection.style.display = 'none';
    buttonEditorSection.style.display = 'none';

    if (elementData.type === 'text') {
        textEditorSection.style.display = 'flex';
    } else if (elementData.type === 'image') {
        imageEditorSection.style.display = 'flex';
    } else if (elementData.type === 'background') {
        backgroundEditorSection.style.display = 'flex';
    } else if (elementData.type === 'textarea') {
        textareaEditorSection.style.display = 'flex';
    } else if (elementData.type === 'button') {
        buttonEditorSection.style.display = 'flex';
    } else {
        hideCustomElementStyleEditor();
        return;
    }
    updateCustomElementStyleEditorUI();

    const parentNodeRect = parentNode.getBoundingClientRect();
    let topPosition = parentNodeRect.top;

    // Sprawdź, czy główny edytor stylów jest widoczny dla tego samego węzła
    if (styleEditor.style.display === 'block' && currentNodeForStyle && currentNodeForStyle.id === parentNode.id) {
        const mainEditorRect = styleEditor.getBoundingClientRect();
        topPosition = mainEditorRect.bottom + 10; // Ustaw pod głównym edytorem
    }

    // Ensure node style editor is hidden when showing custom element style editor
    try { if (typeof hideStyleEditor === 'function') hideStyleEditor(); } catch (e) {}
    if (typeof window.applyPinnedPanelLayout === 'function') window.applyPinnedPanelLayout(customElementStyleEditor);
    // Override overflow for this specific editor in case layout helper reset it
    customElementStyleEditor.style.overflow = 'hidden';
    customElementStyleEditor.style.display = 'block';
}

function hideCustomElementStyleEditor() {
    if (customElementStyleEditor) {
        customElementStyleEditor.style.display = 'none';
    }
    const selectedCustom = document.querySelector('.custom-element.selected');
    if (selectedCustom) {
        selectedCustom.classList.remove('selected');
    }
    activeStyledCustomElement = null;
}

function updateCustomElementStyleEditorUI() {
    if (!customElementStyleEditor || !activeStyledCustomElement) return;
    const styles = activeStyledCustomElement.styles;
    const type = activeStyledCustomElement.type;
    const elementDOM = document.getElementById(activeStyledCustomElement.id);
    if (!elementDOM) return;

    // Update snap to parent toggle state
    const snapToggle = customElementStyleEditor.querySelector(`[data-editor-section="${type}"] [data-command="toggleSnap"]`);
    if (snapToggle) {
        snapToggle.classList.toggle('active', activeStyledCustomElement.snapToParent);
    }

    const editorSection = customElementStyleEditor.querySelector(`[data-editor-section="${type}"]`);

    if (type === 'text') {
        // Migracja w locie dla starych wartości RGBA w backgroundColor
        if (typeof styles.backgroundColor === 'string' && styles.backgroundColor.startsWith('rgba')) {
            const match = styles.backgroundColor.match(/rgba?(\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?/);
            if (match) {
                const r = parseInt(match[1]);
                const g = parseInt(match[2]);
                const b = parseInt(match[3]);
                styles.backgroundColor = `#${(1 << 24 | r << 16 | g << 8 | b).toString(16).slice(1).padStart(6, '0')}`;
                styles.backgroundOpacity = match[4] !== undefined ? parseFloat(match[4]) : 1;
            }
        }

        // Aktualizuj pola input dla tekstu
        editorSection.querySelector('[data-style="color"]').value = styles.color || '#000000';
        editorSection.querySelector('[data-style="fontSize"]').value = styles.fontSize || 14;
        editorSection.querySelector('[data-style="backgroundColor"]').value = styles.backgroundColor || '#ffffff';
        editorSection.querySelector('[data-style="backgroundOpacity"]').value = styles.backgroundOpacity !== undefined ? styles.backgroundOpacity : 0.8;
        editorSection.querySelector('[data-style="borderColor"]').value = styles.borderColor || '#cccccc';
        editorSection.querySelector('[data-style="borderWidth"]').value = styles.borderWidth !== undefined ? styles.borderWidth : 1;
        editorSection.querySelector('[data-style="borderStyle"]').value = styles.borderStyle || 'solid';

        // Aktualizuj przyciski na pasku narzędzi
        const toolbar = editorSection.querySelector('.custom-element-style-editor-toolbar');
        toolbar.querySelector('[data-style="fontWeight"]').classList.toggle('active', styles.fontWeight === 'bold');
        toolbar.querySelector('[data-style="fontStyle"]').classList.toggle('active', styles.fontStyle === 'italic');
        toolbar.querySelector('[data-style="textDecoration"]').classList.toggle('active', styles.textDecoration === 'underline');
        toolbar.querySelectorAll('[data-style="textAlign"]').forEach(btn => {
            btn.classList.toggle('active', btn.dataset.value === (styles.textAlign || 'left'));
        });
        editorSection.querySelector('[data-command="toggleRelative"]').classList.toggle('active', !activeStyledCustomElement.isRelative);
    } else if (type === 'image') {
        editorSection.querySelector('[data-style="borderColor"]').value = styles.borderColor || '#cccccc';
        editorSection.querySelector('[data-style="borderWidth"]').value = styles.borderWidth !== undefined ? styles.borderWidth : 1;
        editorSection.querySelector('[data-style="borderStyle"]').value = styles.borderStyle || 'dashed';
        editorSection.querySelector('[data-style-section="custom-image-remover"]').style.display = activeStyledCustomElement.src ? 'flex' : 'none';
        editorSection.querySelector('[data-command="toggleRelative"]').classList.toggle('active', !activeStyledCustomElement.isRelative);
    } else if (type === 'background') {
        // Background editor fields
        editorSection.querySelector('[data-style="backgroundColor"]').value = styles.backgroundColor || '#ffffff';
        editorSection.querySelector('[data-style="backgroundOpacity"]').value = styles.backgroundOpacity !== undefined ? styles.backgroundOpacity : 1;
        editorSection.querySelector('[data-style="borderColor"]').value = styles.borderColor || '#cccccc';
        editorSection.querySelector('[data-style="borderWidth"]').value = styles.borderWidth !== undefined ? styles.borderWidth : 0;
        editorSection.querySelector('[data-style="borderStyle"]').value = styles.borderStyle || 'none';
        editorSection.querySelector('[data-style="borderRadius"]').value = styles.borderRadius !== undefined ? styles.borderRadius : 0;
        editorSection.querySelector('[data-command="toggleRelative"]').classList.toggle('active', !activeStyledCustomElement.isRelative);
    } else if (type === 'textarea') {
        // Podstawowe style tekstu
        editorSection.querySelector('[data-style="fontSize"]').value = styles.fontSize || 14;
        editorSection.querySelector('[data-style="fontFamily"]').value = styles.fontFamily || 'Arial, sans-serif';
        editorSection.querySelector('[data-style="lineHeight"]').value = styles.lineHeight || 1.4;
        editorSection.querySelector('[data-style="color"]').value = styles.color || '#ecf0f1';
        
        // Style tła
        editorSection.querySelector('[data-style="backgroundColor"]').value = styles.backgroundColor || '#2c3e50';
        editorSection.querySelector('[data-style="backgroundOpacity"]').value = styles.backgroundOpacity !== undefined ? styles.backgroundOpacity : 0.9;
        
        // Style ramki
        editorSection.querySelector('[data-style="borderColor"]').value = styles.borderColor || '#34495e';
        editorSection.querySelector('[data-style="borderWidth"]').value = styles.borderWidth !== undefined ? styles.borderWidth : 1;
        editorSection.querySelector('[data-style="borderStyle"]').value = styles.borderStyle || 'solid';
        editorSection.querySelector('[data-style="borderRadius"]').value = styles.borderRadius !== undefined ? styles.borderRadius : 4;
        
        // Padding i rozmiary
        editorSection.querySelector('[data-style="padding"]').value = styles.padding !== undefined ? styles.padding : 8;
        
        // Toolbar buttons
        const toolbar = editorSection.querySelector('.textarea-toolbar');
        toolbar.querySelector('[data-style="fontWeight"]').classList.toggle('active', styles.fontWeight === 'bold');
        toolbar.querySelector('[data-style="fontStyle"]').classList.toggle('active', styles.fontStyle === 'italic');
        toolbar.querySelector('[data-style="textDecoration"]').classList.toggle('active', styles.textDecoration === 'underline');
        toolbar.querySelectorAll('[data-style="textAlign"]').forEach(btn => {
            btn.classList.toggle('active', btn.dataset.value === (styles.textAlign || 'left'));
        });
        
        editorSection.querySelector('[data-command="toggleRelative"]').classList.toggle('active', !activeStyledCustomElement.isRelative);
    } else if (type === 'button') {
        const buttonEditor = editorSection;
        buttonEditor.querySelector('[data-style="color"]').value = styles.color || '#000000';
        buttonEditor.querySelector('[data-style="backgroundColor"]').value = styles.backgroundColor || '#007bff';
        buttonEditor.querySelector('[data-style="backgroundOpacity"]').value = styles.backgroundOpacity !== undefined ? styles.backgroundOpacity : 1;
        buttonEditor.querySelector('[data-style="borderColor"]').value = styles.borderColor || '#cccccc';
        buttonEditor.querySelector('[data-style="borderWidth"]').value = styles.borderWidth !== undefined ? styles.borderWidth : 1;
        buttonEditor.querySelector('[data-style="borderStyle"]').value = styles.borderStyle || 'solid';
        buttonEditor.querySelector('[data-style="borderRadius"]').value = styles.borderRadius !== undefined ? styles.borderRadius : 0;
        buttonEditor.querySelector('[data-command="toggleRelative"]').classList.toggle('active', !activeStyledCustomElement.isRelative);
    }

    // Update common fields for all types
    editorSection.querySelector('[data-style="width"]').value = Math.round(elementDOM.offsetWidth);
    editorSection.querySelector('[data-style="height"]').value = Math.round(elementDOM.offsetHeight);
    editorSection.querySelector('[data-style="left"]').value = Math.round(parseFloat(elementDOM.style.left));
    editorSection.querySelector('[data-style="top"]').value = Math.round(parseFloat(elementDOM.style.top));
    editorSection.querySelector('[data-style="zIndex"]').value = elementDOM.style.zIndex || 10;
}

window.addCustomElementToNode = function(nodeData, customElementData) {
    if (window.undoRedoManager && window.AddCustomElementCommand) {
        const cmd = new window.AddCustomElementCommand(nodeData.id, customElementData);
        window.undoRedoManager.execute(cmd);
    } else {
        nodeData.customElements.push(customElementData);
        window.createCustomElementDOM(customElementData, nodeData.element);
        if (typeof window.saveNodeData === 'function') window.saveNodeData();
    }
};