// Deklaracje zmiennych dla UI
let styleEditor = null;
let currentNodeForStyle = null;
let isDraggingStyleEditor = false;
let contextMenu = null;
let currentContextMenuTarget = null;
let currentContextMenuCustomElementTarget = null; // If user right-clicked a custom element, keep track of it
let openNoteEditors = {};
let highestZIndex = 2100;
let connectionStyleEditor = null;
let currentConnectionForStyle = null;
let copiedCustomElement = null;
let copiedNode = null; // For node copy/paste functionality
let isDraggingConnStyleEditor = false;
let customElementStyleEditor = null;
let activeStyledCustomElement = null;
let isDraggingCustomElementStyleEditor = false;
let titleTooltip = null; // Moved from script.js
let isDevMode = false;
let styleChangeStartValue = null; // For undo/redo style changes

// Zmienne globalne dla modułów Electron i Node.js, aby uniknąć redeklaracji
let ipcRenderer = null;
let webUtils = null;
let path = null;
let fs = null;

try {
    // Sprawdzamy, czy jesteśmy w środowisku Electron
    const electron = require('electron');
    ipcRenderer = electron.ipcRenderer;
    webUtils = electron.webUtils;
    ipcRenderer.on('set-dev-mode', (event, devMode) => {
        isDevMode = devMode;
    });
    path = require('path');
    fs = require('fs');
} catch (e) {
    console.warn('Nie można załadować modułów Electron/Node.js. Aplikacja może nie działać poprawnie poza środowiskiem Electron.');
}

function onNodeDoubleClick(e) {
    const nodeEl = e.currentTarget;
    // Nie wchodź w tryb edycji, jeśli jesteśmy w trybie edycji układu
    if (nodeEl.classList.contains('layout-editing')) return;

    enterTextEditMode(nodeEl);
}

function enterTextEditMode(nodeEl) {
    nodeEl.classList.add('text-editing');
    const nodeData = nodes.find(n => n.id === nodeEl.id);
    if (!nodeData) return;

    // Uczyń edytowalnymi wszystkie elementy tekstowe
    nodeData.customElements.forEach(elData => {
        if (elData.type === 'text') {
            const customEl = document.getElementById(elData.id);
            if (customEl) customEl.contentEditable = true;
        }
    });

    // Dodaj globalny listener, aby wyjść z trybu edycji po kliknięciu na zewnątrz
    setTimeout(() => { // Opóźnienie, aby ten sam click nie zamknął edycji
        document.addEventListener('mousedown', onExitEditModeHandler, { once: true });
    }, 0);
}

function onExitEditModeHandler(e) {
    const editingNode = document.querySelector('.node.text-editing');
    if (editingNode && !editingNode.contains(e.target)) {
        exitTextEditMode(editingNode);
    } else if (editingNode) {
        // Jeśli kliknięto wewnątrz, ponownie ustaw nasłuchiwanie
        document.addEventListener('mousedown', onExitEditModeHandler, { once: true });
    }
}

function exitTextEditMode(nodeEl) {
    if (!nodeEl) return;
    nodeEl.classList.remove('text-editing');
    const nodeData = nodes.find(n => n.id === nodeEl.id);
    if (!nodeData) return;

    // Zapisz zmiany i wyłącz edycję dla wszystkich elementów niestandardowych
    nodeData.customElements.forEach(elData => {
        if (elData.type === 'text') {
            const customEl = document.getElementById(elData.id);
            if (customEl) {
                elData.content = customEl.textContent;
                customEl.contentEditable = false;
            }
        }
    });

    // Zaktualizuj główny tekst węzła (dla tooltipa) na podstawie pierwszego elementu tekstowego
    const mainTextElementData = nodeData.customElements.find(el => el.type === 'text');
    if (mainTextElementData) {
        nodeData.text = mainTextElementData.content;
    }
}

function addNameToConnection() {
    if (!currentContextMenuTarget) return;
    const connection = connections.find(conn => conn.handle === currentContextMenuTarget);
    if (!connection) return;

    showCustomPrompt('Wpisz nazwę dla połączenia:', connection.label || '').then(name => {
        if (name !== null) { // Użytkownik nie kliknął "Anuluj"
            connection.label = name;
            if (!connection.labelElement) {
                const text = document.createElementNS('http://www.w3.org/2000/svg', 'text');
                text.setAttribute('fill', '#333');
                text.setAttribute('text-anchor', 'middle'); // Wyśrodkuj tekst
                text.setAttribute('dy', '-8'); // Lekkie przesunięcie w górę
                text.style.pointerEvents = 'none'; // Etykieta nie powinna być klikalna
                svg.appendChild(text);
                connection.labelElement = text;
            }
            connection.labelElement.textContent = name;
            // Zastosuj istniejące lub domyślne style do nowej etykiety
            applyConnectionLabelStyles(connection);
            updateLinePosition(connection); // Zaktualizuj pozycję
        }
        hideContextMenu();
    });
}

function clearClipboard() {
    // Use the new global clipboard system if available
    if (typeof window.ClipboardAdapter !== 'undefined') {
        window.ClipboardAdapter.clearAll();
    } else {
        // Fallback to original implementation
        if (clonedNode || copiedStyle || copiedSize || copiedLayout || copiedContent) {
            clonedNode = null;
            toggleCopyModeBtn.classList.remove('has-style');

            copiedStyle = null;
            copyStyleBtn.classList.remove('has-style');
            
            copiedSize = null;
            copySizeBtn.classList.remove('has-style');

            copiedLayout = null;
            copyLayoutBtn.classList.remove('has-style');

            copiedContent = null;
            copyContentBtn.classList.remove('has-style');
        }
    }
    setCopySource(null);
}

function updateCursorForCopyModes() {
    if (isStyleCopyMode || isSizeCopyMode || isLayoutCopyMode || isContentCopyMode) {
        canvas.style.cursor = 'copy';
    } else {
        canvas.style.cursor = 'grab';
    }
}

function resetAllCopyModes() {
    if (isStyleCopyMode) toggleStyleCopyMode();
    if (isSizeCopyMode) toggleSizeCopyMode();
    if (isLayoutCopyMode) toggleLayoutCopyMode();
    if (isContentCopyMode) toggleContentCopyMode();
}

function toggleMasterCopyMode() {
    isMasterCopyModeActive = toggleCopyModeBtn.classList.toggle('active');

    if (isMasterCopyModeActive) {
        copyOptionsContainer.style.display = 'flex';
    } else {
        copyOptionsContainer.style.display = 'none';
        resetAllCopyModes();
        clonedNode = null;
        toggleCopyModeBtn.classList.remove('has-style');
        setCopySource(null);
    }
}

function toggleStyleCopyMode() {
    isStyleCopyMode = !isStyleCopyMode;
    copyStyleBtn.classList.toggle('active', isStyleCopyMode);

    if (isStyleCopyMode) {
        // When activating a sub-mode, clear the main clone clipboard
        clonedNode = null;
        toggleCopyModeBtn.classList.remove('has-style');
        setCopySource(null);
    } else {
        copiedStyle = null; // Reset on deactivation
        copyStyleBtn.classList.remove('has-style');
    }
    updateCursorForCopyModes();
}

function toggleSizeCopyMode() {
    isSizeCopyMode = !isSizeCopyMode;
    copySizeBtn.classList.toggle('active', isSizeCopyMode);

    if (isSizeCopyMode) {
        clonedNode = null;
        toggleCopyModeBtn.classList.remove('has-style');
        setCopySource(null);
    } else {
        copiedSize = null; // Reset on deactivation
        copySizeBtn.classList.remove('has-style');
    }
    updateCursorForCopyModes();
}

function toggleLayoutCopyMode() {
    isLayoutCopyMode = !isLayoutCopyMode;
    copyLayoutBtn.classList.toggle('active', isLayoutCopyMode);

    if (isLayoutCopyMode) {
        clonedNode = null;
        toggleCopyModeBtn.classList.remove('has-style');
        setCopySource(null);
    } else {
        copiedLayout = null;
        copyLayoutBtn.classList.remove('has-style');
    }
    updateCursorForCopyModes();
}

function toggleContentCopyMode() {
    isContentCopyMode = !isContentCopyMode;
    copyContentBtn.classList.toggle('active', isContentCopyMode);

    if (isContentCopyMode) {
        clonedNode = null;
        toggleCopyModeBtn.classList.remove('has-style');
        setCopySource(null);
    } else {
        copiedContent = null; // Reset on deactivation
        copyContentBtn.classList.remove('has-style');
    }
    updateCursorForCopyModes();
}

function setCopySource(element) {
    if (copySourceNodeEl) {
        copySourceNodeEl.classList.remove('copy-source');
    }
    if (element) {
        element.classList.add('copy-source');
        copySourceNodeEl = element;
    } else {
        copySourceNodeEl = null;
    }
}

// --- Zarządzanie menu kontekstowym ---
function createContextMenu() {
    contextMenu = document.createElement('div');
    contextMenu.id = 'context-menu';
    contextMenu.className = 'custom-context-menu';
    document.body.appendChild(contextMenu);
}

function showContextMenu(x, y, type) {
    contextMenu.innerHTML = ''; // Wyczyść poprzednie opcje
    
    // Store context menu position for paste operations
    window.lastContextMenuPosition = { x: x, y: y };

    if (type === 'group') {
        const alignV = document.createElement('div');
        alignV.className = 'context-menu-item';
        alignV.innerHTML = '<i class="fa-solid fa-align-center"></i><span>Wyrównaj w pionie</span>';
        alignV.onclick = () => {
            alignNodesVertically();
            hideContextMenu();
        };
        contextMenu.appendChild(alignV);

        const alignH = document.createElement('div');
        alignH.className = 'context-menu-item';
        alignH.innerHTML = '<i class="fa-solid fa-align-left"></i><span>Wyrównaj w poziomie</span>';
        alignH.onclick = () => {
            alignNodesHorizontally();
            hideContextMenu();
        };
        contextMenu.appendChild(alignH);

        contextMenu.appendChild(document.createElement('div')).className = 'context-menu-separator';

        const zIndexDiv = document.createElement('div');
        zIndexDiv.className = 'context-menu-input-row';

        // For multiple selections, show a common input field
        if (selectedNodes.size > 1) {
            // Get the current layer value - if all selected nodes have the same layer, use that, otherwise empty
            let commonZIndex = null;
            let isFirst = true;
            
            selectedNodes.forEach(nodeId => {
                const node = nodes.find(n => n.id === nodeId);
                if (node) {
                    if (isFirst) {
                        commonZIndex = node.zIndex || 0;
                        isFirst = false;
                    } else if (commonZIndex !== (node.zIndex || 0)) {
                        commonZIndex = ''; // Different values found
                    }
                }
            });

            zIndexDiv.innerHTML = `<label>Warstwa dla ${selectedNodes.size} elementów:</label><input type="number" value="${commonZIndex}" data-context-action="set-z-index">`;
        } else {
            // Single node selected - show its layer value
            const nodeData = nodes.find(n => n.id === currentContextMenuTarget.id);
            zIndexDiv.innerHTML = `<label>Warstwa:</label><input type="number" value="${nodeData?.zIndex || 0}" data-context-action="set-z-index">`;
        }
        contextMenu.appendChild(zIndexDiv);

        // Add event listener for z-index input
        const zIndexInput = zIndexDiv.querySelector('input[data-context-action="set-z-index"]');
        if (zIndexInput) {
            zIndexInput.addEventListener('change', (e) => {
                const newZIndex = parseInt(e.target.value, 10);
                if (!isNaN(newZIndex)) {
                    if (selectedNodes.size > 1) {
                        // Update all selected nodes
                        selectedNodes.forEach(nodeId => {
                            const nodeToUpdate = nodes.find(n => n.id === nodeId);
                            if (nodeToUpdate) {
                                nodeToUpdate.zIndex = newZIndex;
                                nodeToUpdate.element.style.zIndex = newZIndex;
                            }
                        });
                    } else if (currentContextMenuTarget) {
                        // Update single selected node
                        const nodeToUpdate = nodes.find(n => n.id === currentContextMenuTarget.id);
                        if (nodeToUpdate) {
                            nodeToUpdate.zIndex = newZIndex;
                            nodeToUpdate.element.style.zIndex = newZIndex;
                        }
                    }
                }
            });
        }

        contextMenu.appendChild(document.createElement('div')).className = 'context-menu-separator';

        // Add copy option for multiple selected nodes
        const copyBtn = document.createElement('div');
        copyBtn.className = 'context-menu-item';
        copyBtn.innerHTML = `<i class="fa-solid fa-copy"></i><span>Kopiuj zaznaczone (${selectedNodes.size})</span>`;
        copyBtn.onclick = () => {
            // Get data for all selected nodes with validation
            const nodesToCopy = [];
            const validSelectedNodes = new Set();
            
            console.log('Selected nodes before validation:', selectedNodes.size, Array.from(selectedNodes));
            
            // Validate and clean up selected nodes
            selectedNodes.forEach(nodeId => {
                const nodeData = nodes.find(n => n.id === nodeId);
                const nodeElement = document.getElementById(nodeId);
                
                if (nodeData && nodeElement) {
                    console.log('Found valid node data:', nodeData.id, nodeData.text);
                    nodesToCopy.push(nodeData);
                    validSelectedNodes.add(nodeId);
                } else {
                    console.warn('Invalid node found and removed from selection:', nodeId);
                    // Remove invalid node from selection
                    if (nodeElement) {
                        nodeElement.classList.remove('selected');
                    }
                }
            });
            
            // Update selectedNodes to only contain valid nodes
            selectedNodes.clear();
            validSelectedNodes.forEach(nodeId => selectedNodes.add(nodeId));
            
            if (nodesToCopy.length > 0) {
                // Clear any existing clipboard data to prevent conflicts
                if (typeof window.globalClipboard !== 'undefined') {
                    window.globalClipboard.clear();
                }

                // Build serializable payload (exclude DOM refs like element)
                const deepClone = (obj) => {
                    try { if (typeof structuredClone === 'function') return structuredClone(obj); } catch(e) {}
                    return JSON.parse(JSON.stringify(obj));
                };

                const preparedNodes = nodesToCopy.map(node => {
                    const x = parseFloat(node.element?.style?.left) || node.x || 0;
                    const y = parseFloat(node.element?.style?.top) || node.y || 0;
                    return {
                        id: node.id,
                        text: node.text || '',
                        note: node.note || '',
                        secondaryText: node.secondaryText || '',
                        styles: node.styles ? deepClone(node.styles) : {},
                        customElements: Array.isArray(node.customElements) ? deepClone(node.customElements) : [],
                        zIndex: node.zIndex || 0,
                        x, y,
                        _copyTimestamp: Date.now() + Math.random()
                    };
                });

                // Also collect connections between the selected nodes so they can be pasted together
                try {
                    const selectedIdSet = new Set(nodesToCopy.map(n => n.id));
                    const deepClone = (obj) => { try { if (typeof structuredClone === 'function') return structuredClone(obj); } catch(e) {} return JSON.parse(JSON.stringify(obj)); };
                    const connectionsBetween = (window.connections || [])
                        .filter(c => selectedIdSet.has(c.from) && selectedIdSet.has(c.to))
                        .map(c => ({ from: c.from, to: c.to, styles: deepClone(c.styles || {}), label: c.label }));

                    if (connectionsBetween.length > 0) {
                        // Append a metadata object to the payload that contains connections
                        preparedNodes.push({ _connections: connectionsBetween });
                    }
                } catch (e) {
                    console.warn('Failed to collect connections for clipboard payload', e);
                }

                console.log('Copying nodes (sanitized):', preparedNodes.length, preparedNodes);

                // Use convenience helper for nodes
                if (typeof window.copyNodes === 'function') {
                    window.copyNodes(preparedNodes, 'context-menu-group');
                    showToast(`Skopiowano ${preparedNodes.length} węzłów do schowka`, 'info');
                } else if (typeof window.globalClipboard !== 'undefined') {
                    window.globalClipboard.copy(preparedNodes, window.globalClipboard.getTypes().NODE, 'context-menu-group');
                    showToast(`Skopiowano ${preparedNodes.length} węzłów do schowka`, 'info');
                } else {
                    console.warn('Global clipboard not available');
                }
            } else {
                showToast('Brak prawidłowych węzłów do skopiowania', 'warning');
            }
            hideContextMenu();
        };
        contextMenu.appendChild(copyBtn);

        // Add paste option for multiple selected nodes
        const pasteBtn = document.createElement('div');
        pasteBtn.className = 'context-menu-item';
        pasteBtn.innerHTML = `<i class="fa-solid fa-paste"></i><span>Wklej</span>`;
        pasteBtn.onclick = () => {
            // Get current mouse position
            const mousePos = window.lastContextMenuPosition || { x: window.innerWidth / 2, y: window.innerHeight / 2 };
            window.pasteNodesAtPosition(mousePos.x, mousePos.y);
            hideContextMenu();
        };
        contextMenu.appendChild(pasteBtn);

        const deleteBtn = document.createElement('div');
        deleteBtn.innerHTML = `<i class="fa-solid fa-trash"></i><span>Usuń zaznaczone (${selectedNodes.size})</span>`;
        deleteBtn.className = 'delete-option';
        deleteBtn.onclick = window.deleteSelectedNodes;
        contextMenu.appendChild(deleteBtn);
    } else if (type === 'connection') {
        const connection = connections.find(conn => conn.handle === currentContextMenuTarget);
        if (!connection) return;

        const addNameBtn = document.createElement('div');
        addNameBtn.className = 'context-menu-item';
        addNameBtn.innerHTML = '<i class="fa-solid fa-font"></i><span>Dodaj/Edytuj nazwę</span>';
        addNameBtn.onclick = addNameToConnection;
        contextMenu.appendChild(addNameBtn);

        const editStyleBtn = document.createElement('div');
        editStyleBtn.className = 'context-menu-item';
        editStyleBtn.innerHTML = '<i class="fa-solid fa-palette"></i><span>Edytuj styl</span>';
        editStyleBtn.onclick = openConnectionStyleEditor;
        contextMenu.appendChild(editStyleBtn);

        // Add separator before layer options
        contextMenu.appendChild(document.createElement('div')).className = 'context-menu-separator';

        // Add z-index input
        const zIndexDiv = document.createElement('div');
        zIndexDiv.className = 'context-menu-input-row';
        zIndexDiv.innerHTML = `<label>Warstwa (z-index):</label><input type="number" value="${connection.styles?.zIndex || 5}" data-context-action="set-z-index">`;
        contextMenu.appendChild(zIndexDiv);

        // Add event listener for z-index input
        const zIndexInput = zIndexDiv.querySelector('input[data-context-action="set-z-index"]');
        if (zIndexInput) {
            zIndexInput.addEventListener('change', (e) => {
                const newZIndex = parseInt(e.target.value, 10);
                if (!isNaN(newZIndex)) {
                    connection.styles.zIndex = newZIndex;
                    if (connection.lineGroup) {
                        connection.lineGroup.style.zIndex = newZIndex;
                        const groups = Array.from(window.connectionsContainer.children);
                        groups.sort((a, b) => {
                            const zIndexA = parseInt(a.style.zIndex) || 0;
                            const zIndexB = parseInt(b.style.zIndex) || 0;
                            return zIndexA - zIndexB;
                        });
                        groups.forEach(g => window.connectionsContainer.appendChild(g));
                    }
                }
            });
        };

        contextMenu.appendChild(document.createElement('div')).className = 'context-menu-separator';

        const deleteBtn = document.createElement('div');
        deleteBtn.innerHTML = '<i class="fa-solid fa-trash"></i><span>Usuń połączenie</span>';
        deleteBtn.className = 'delete-option';
        deleteBtn.onclick = deleteConnection;
        contextMenu.appendChild(deleteBtn);
    } else if (type === 'node') {
        const styleBtn = document.createElement('div');
        styleBtn.className = 'context-menu-item';
        styleBtn.innerHTML = '<i class="fa-solid fa-palette"></i><span>Zmień styl</span>';
        styleBtn.onclick = openStyleEditor;
        contextMenu.appendChild(styleBtn);

        const nodeData = nodes.find(n => n.id === currentContextMenuTarget.id);
        // Determine node type (from model or DOM) to adapt context menu
        const nodeEl = currentContextMenuTarget;
        const nodeType = (nodeData && nodeData.type) || nodeEl?.dataset?.nodeType || 'node';
        
        // Add lock/unlock option for background nodes
        if (nodeType.includes('background')) {
            const lockBtn = document.createElement('div');
            lockBtn.className = 'context-menu-item';
            const isLocked = nodeData && nodeData.isLocked;

            lockBtn.innerHTML = isLocked 
                ? '<i class="fa-solid fa-unlock"></i><span>Odblokuj</span>' 
                : '<i class="fa-solid fa-lock"></i><span>Zablokuj</span>';

            lockBtn.onclick = () => {
                if (nodeData) {
                    nodeData.isLocked = !isLocked;
                    nodeEl.classList.toggle('locked', !isLocked);
                    if (typeof saveNodeData === 'function') {
                         saveNodeData();
                    }
                }
                hideContextMenu();
            };
            contextMenu.appendChild(lockBtn);
            contextMenu.appendChild(document.createElement('div')).className = 'context-menu-separator';
        }

        // If node contains main text, or if a custom element with editable text was right-clicked,
        // show quick 'Edytuj tekst'
        const customClickedHasText = (typeof currentContextMenuCustomElementTarget !== 'undefined' && currentContextMenuCustomElementTarget && (currentContextMenuCustomElementTarget.querySelector('.custom-element-text') || currentContextMenuCustomElementTarget.querySelector('textarea')));
        if (nodeType.includes('text') || customClickedHasText) {
            const editTextQuickBtn = document.createElement('div');
            editTextQuickBtn.className = 'context-menu-item';
            editTextQuickBtn.innerHTML = '<i class="fa-solid fa-font"></i><span>Edytuj tekst</span>';
            editTextQuickBtn.onclick = () => {
                // If user right-clicked a custom element inside the node, prefer editing that element's text
                let textEl = null;
                if (typeof currentContextMenuCustomElementTarget !== 'undefined' && currentContextMenuCustomElementTarget) {
                    // Prefer a custom-element-text wrapper, otherwise a textarea
                    textEl = currentContextMenuCustomElementTarget.querySelector('.custom-element-text') || currentContextMenuCustomElementTarget.querySelector('textarea');
                }
                // Fall back to the node title text
                if (!textEl) textEl = nodeEl.querySelector('.node-text');

                if (!textEl) {
                    hideContextMenu();
                    return;
                }

                if (textEl.tagName === 'TEXTAREA') {
                    textEl.focus();
                    // Select all text for convenience
                    textEl.setSelectionRange(0, textEl.value.length);
                } else if (typeof window.enableTextEditing === 'function') {
                    window.enableTextEditing(textEl);
                }
                hideContextMenu();
            };
            contextMenu.appendChild(editTextQuickBtn);
        }

        // For image nodes, provide a quick replace image action (opens file picker)
        // Do NOT show this for pure background nodes
        if (nodeType.includes('image')) {
            const replaceBtn = document.createElement('div');
            replaceBtn.className = 'context-menu-item';
            replaceBtn.innerHTML = '<i class="fa-solid fa-image"></i><span>Zmień obraz/tło</span>';
            replaceBtn.onclick = async () => {
                // Try to open file picker via invisible input and then handle selection
                const input = document.createElement('input');
                input.type = 'file';
                input.accept = 'image/*';
                input.style.display = 'none';
                document.body.appendChild(input);
                input.onchange = (ev) => {
                    const file = ev.target.files && ev.target.files[0];
                    if (file) {
                        const reader = new FileReader();
                        reader.onload = (r) => {
                            // If node has a custom image element, try to replace its src
                            const imgEl = nodeEl.querySelector('img');
                            if (imgEl) imgEl.src = r.target.result;
                            // Otherwise, set as backgroundImage via styleEditor
                            if (nodeData) {
                                nodeData.styles.backgroundImage = `url('${r.target.result}')`;
                                window.applyStylesToElement(nodeEl, nodeData);
                                if (typeof saveNodeData === 'function') saveNodeData();
                            }
                        };
                        reader.readAsDataURL(file);
                    }
                    input.remove();
                    hideContextMenu();
                };
                input.click();
            };
            contextMenu.appendChild(replaceBtn);
        }
        // Allow editing layout only for nodes with custom layout AND not for background nodes
        if (nodeData && nodeData.styles.titlePosition === 'custom' && !nodeType.includes('background')) {
            const editLayoutBtn = document.createElement('div');
            editLayoutBtn.className = 'context-menu-item';
            const isEditing = currentContextMenuTarget.classList.contains('layout-editing');
            editLayoutBtn.innerHTML = isEditing ? '<i class="fa-solid fa-check"></i><span>Zakończ edycję układu</span>' : '<i class="fa-solid fa-edit"></i><span>Edytuj układ</span>';
            editLayoutBtn.onclick = toggleLayoutEditingFromContextMenu;
            contextMenu.appendChild(editLayoutBtn);
        }

        const addNoteBtn = document.createElement('div');
        addNoteBtn.className = 'context-menu-item';
        addNoteBtn.innerHTML = '<i class="fa-solid fa-note-sticky"></i><span>Dodaj/Edytuj notatkę</span>';
        addNoteBtn.onclick = openNoteEditorFromContextMenu;
        contextMenu.appendChild(addNoteBtn);

        // Add "Save as Template" option
        const saveAsTemplateBtn = document.createElement('div');
        saveAsTemplateBtn.className = 'context-menu-item';
        saveAsTemplateBtn.innerHTML = '<i class="fa-solid fa-save"></i><span>Zapisz jako szablon</span>';
        saveAsTemplateBtn.onclick = async () => {
            const nodeData = nodes.find(n => n.id === currentContextMenuTarget.id);
            if (nodeData) {
                const templateNode = {
                    text: nodeData.text || '',
                    note: nodeData.note || '',
                    secondaryText: nodeData.secondaryText || '',
                    styles: JSON.parse(JSON.stringify(nodeData.styles || {})),
                    customElements: Array.isArray(nodeData.customElements) ? JSON.parse(JSON.stringify(nodeData.customElements)) : [],
                    zIndex: nodeData.zIndex || 0
                };
                
                try {
                    const savedPath = await ipcRenderer.invoke('save-node-template', templateNode);
                    if (savedPath) {
                        console.log('Szablon węzła zapisany w:', savedPath);
                        showToast('Szablon węzła został zapisany pomyślnie', 'success');
                    }
                } catch (error) {
                    console.error('Błąd podczas zapisywania szablonu:', error);
                    showToast('Nie udało się zapisać szablonu', 'error');
                }
            }
            hideContextMenu();
        };
        contextMenu.appendChild(saveAsTemplateBtn);

        const deleteBtn = document.createElement('div');
        deleteBtn.className = 'context-menu-item delete-option';
        deleteBtn.innerHTML = '<i class="fa-solid fa-trash"></i><span>Usuń węzeł</span>';
        deleteBtn.onclick = window.deleteNode;
        contextMenu.appendChild(deleteBtn);

        // Add separator before copy/paste options
        contextMenu.appendChild(document.createElement('div')).className = 'context-menu-separator';

        // Copy options: multi-copy if multiple selected and target is selected; else single copy
        const isTargetSelected = selectedNodes.has(currentContextMenuTarget.id);
        const multiSelected = selectedNodes.size > 1 && isTargetSelected;

        const makeSanitizedNodes = (list) => {
            const deepClone = (o) => { try { if (typeof structuredClone === 'function') return structuredClone(o); } catch(e) {} return JSON.parse(JSON.stringify(o)); };
            return list.map(node => {
                const x = parseFloat(node.element?.style?.left) || node.x || 0;
                const y = parseFloat(node.element?.style?.top) || node.y || 0;
                return {
                    id: node.id,
                    text: node.text || '',
                    note: node.note || '',
                    secondaryText: node.secondaryText || '',
                    styles: node.styles ? deepClone(node.styles) : {},
                    customElements: Array.isArray(node.customElements) ? deepClone(node.customElements) : [],
                    zIndex: node.zIndex || 0,
                    x, y,
                    _copyTimestamp: Date.now() + Math.random()
                };
            });
        };

        if (multiSelected) {
            const copySelectedBtn = document.createElement('div');
            copySelectedBtn.className = 'context-menu-item';
            copySelectedBtn.innerHTML = `<i class="fa-solid fa-copy"></i><span>Kopiuj zaznaczone (${selectedNodes.size})</span>`;
            copySelectedBtn.onclick = () => {
                const toCopy = [];
                selectedNodes.forEach(id => {
                    const nd = nodes.find(n => n.id === id);
                    const el = document.getElementById(id);
                    if (nd && el) toCopy.push(nd);
                });
                if (toCopy.length) {
                    if (typeof window.globalClipboard !== 'undefined') window.globalClipboard.clear();
                    const prepared = makeSanitizedNodes(toCopy);

                    // Collect connections between the selected nodes
                    try {
                        const selectedIdSet = new Set(toCopy.map(n => n.id));
                        const deepClone = (obj) => { try { if (typeof structuredClone === 'function') return structuredClone(obj); } catch(e) {} return JSON.parse(JSON.stringify(obj)); };
                        const connectionsBetween = (window.connections || [])
                            .filter(c => selectedIdSet.has(c.from) && selectedIdSet.has(c.to))
                            .map(c => ({ from: c.from, to: c.to, styles: deepClone(c.styles || {}), label: c.label }));
                        if (connectionsBetween.length > 0) prepared.push({ _connections: connectionsBetween });
                    } catch (e) {
                        console.warn('Failed to collect connections for multi copy payload', e);
                    }

                    if (typeof window.copyNodes === 'function') {
                        window.copyNodes(prepared, 'context-menu-multi');
                    } else if (typeof window.globalClipboard !== 'undefined') {
                        window.globalClipboard.copy(prepared, window.globalClipboard.getTypes().NODE, 'context-menu-multi');
                    }
                    showToast(`Skopiowano ${prepared.length} węzłów do schowka`, 'info');
                } else {
                    showToast('Brak prawidłowych węzłów do skopiowania', 'warning');
                }
                hideContextMenu();
            };
            contextMenu.appendChild(copySelectedBtn);
        } else {
            const copyNodeBtn = document.createElement('div');
            copyNodeBtn.className = 'context-menu-item';
            copyNodeBtn.innerHTML = '<i class="fa-solid fa-copy"></i><span>Kopiuj</span>';
            copyNodeBtn.onclick = () => {
                const nodeData = nodes.find(n => n.id === currentContextMenuTarget.id);
                if (nodeData) {
                    if (typeof window.globalClipboard !== 'undefined') window.globalClipboard.clear();
                    const prepared = makeSanitizedNodes([nodeData]);
                    if (typeof window.copyNodes === 'function') {
                        window.copyNodes(prepared, 'context-menu-single');
                    } else if (typeof window.globalClipboard !== 'undefined') {
                        window.globalClipboard.copy(prepared, window.globalClipboard.getTypes().NODE, 'context-menu-single');
                    }
                    showToast('Węzeł skopiowany do schowka', 'info');
                }
                hideContextMenu();
            };
            contextMenu.appendChild(copyNodeBtn);
        }

        // Add paste option if there's a copied custom element and layout editing mode is active
        const isLayoutEditing = currentContextMenuTarget.classList.contains('layout-editing') || 
                               document.getElementById('global-layout-edit-btn').classList.contains('active');
        
        // Check if there's something in the clipboard that can be pasted
        const hasCustomElementInClipboard = typeof window.globalClipboard !== 'undefined' && 
                                           window.globalClipboard.hasType(window.globalClipboard.getTypes().CUSTOM_ELEMENT);
        
        // Debug logs
        console.log('Node context menu - isLayoutEditing:', isLayoutEditing);
        console.log('Node context menu - copiedCustomElement:', copiedCustomElement);
        console.log('Node context menu - hasCustomElementInClipboard:', hasCustomElementInClipboard);
        if (typeof window.globalClipboard !== 'undefined') {
            console.log('Node context menu - clipboard types:', window.globalClipboard.getTypes());
            console.log('Node context menu - clipboard content:', window.globalClipboard.peek());
        }
        
        // Always show paste option but disable when not possible
        const pasteBtn = document.createElement('div');
        pasteBtn.className = 'context-menu-item';
        // Set dynamic label based on clipboard content
        if (hasCustomElementInClipboard) {
            pasteBtn.innerHTML = '<i class="fa-solid fa-paste"></i><span>Wklej (element)</span>';
        } else if (copiedCustomElement) {
            pasteBtn.innerHTML = '<i class="fa-solid fa-paste"></i><span>Wklej (element)</span>';
        } else {
            pasteBtn.innerHTML = '<i class="fa-solid fa-paste"></i><span>Wklej (element)</span>';
        }
        
        // Check if paste is possible
        const canPaste = (copiedCustomElement || hasCustomElementInClipboard) && isLayoutEditing;
        if (!canPaste) {
            pasteBtn.classList.add('disabled');
            pasteBtn.style.opacity = '0.5';
            pasteBtn.style.cursor = 'not-allowed';
        } else {
            pasteBtn.onclick = () => {
                // Get the element data from clipboard
                let elementToPaste = null;
                
                // Try to get from new clipboard system first
                if (typeof window.globalClipboard !== 'undefined' && 
                    window.globalClipboard.hasType(window.globalClipboard.getTypes().CUSTOM_ELEMENT)) {
                    const clipboardData = window.globalClipboard.paste();
                    if (clipboardData && clipboardData.elements.length > 0) {
                        elementToPaste = clipboardData.elements[0];
                    }
                }
                
                // Fallback to old method
                if (!elementToPaste && copiedCustomElement) {
                    elementToPaste = copiedCustomElement;
                }
                
                if (elementToPaste) {
                    // Create a new custom element based on the copied one
                    const newNodeData = nodes.find(n => n.id === currentContextMenuTarget.id);
                    if (newNodeData) {
                        // Create a copy with a new ID
                        const newElementData = JSON.parse(JSON.stringify(elementToPaste));
                        newElementData.id = `custom-${Date.now()}`;
                        
                        // Add to node via undoable command if available
                        if (window.undoRedoManager && window.AddCustomElementCommand) {
                            const addCmd = new window.AddCustomElementCommand(newNodeData.id, newElementData);
                            window.undoRedoManager.execute(addCmd);
                        } else {
                            if (!newNodeData.customElements) newNodeData.customElements = [];
                            newNodeData.customElements.push(newElementData);
                            window.createCustomElementDOM(newElementData, currentContextMenuTarget);
                            if (typeof saveNodeData === 'function') saveNodeData();
                        }
                        
                        showToast('Element wklejony', 'info');
                    }
                }
                hideContextMenu();
            };
        }
        contextMenu.appendChild(pasteBtn);

        const separator = document.createElement('div');
        separator.className = 'context-menu-separator';
        contextMenu.appendChild(separator);

        const zIndexDiv = document.createElement('div');
        zIndexDiv.className = 'context-menu-input-row';
        // For background-type nodes restrict z-index to a maximum of -1 (backgrounds should be on layer -1)
        const isBackground = (nodeType && nodeType.includes('background'));
        let displayedZ;
        if (isBackground) {
            const zMax = -1;
            displayedZ = (typeof nodeData?.zIndex === 'number') ? Math.min(nodeData.zIndex, zMax) : zMax;
            zIndexDiv.innerHTML = `<label>Warstwa:</label><input type="number" value="${displayedZ}" max="${zMax}" data-context-action="set-z-index">`;
        } else {
            const zMin = 0;
            displayedZ = (typeof nodeData?.zIndex === 'number') ? Math.max(nodeData.zIndex, zMin) : zMin;
            zIndexDiv.innerHTML = `<label>Warstwa:</label><input type="number" value="${displayedZ}" min="${zMin}" data-context-action="set-z-index">`;
        }
        contextMenu.appendChild(zIndexDiv);

        // Add event listener for z-index input
        const zIndexInput = zIndexDiv.querySelector('input[data-context-action="set-z-index"]');
        if (zIndexInput) {
            zIndexInput.addEventListener('change', (e) => {
                let newZIndex = parseInt(e.target.value, 10);
                if (isNaN(newZIndex)) return;
                // If input has a max attribute (background nodes), enforce it as the upper bound.
                const maxAttr = e.target.getAttribute('max');
                const minAttr = e.target.getAttribute('min');
                if (maxAttr !== null) {
                    const maxAllowed = parseInt(maxAttr, 10);
                    if (newZIndex > maxAllowed) newZIndex = maxAllowed;
                }
                if (minAttr !== null) {
                    const minAllowed = parseInt(minAttr, 10);
                    if (newZIndex < minAllowed) newZIndex = minAllowed;
                }
                e.target.value = newZIndex;
                if (currentContextMenuTarget) {
                    const nodeToUpdate = nodes.find(n => n.id === currentContextMenuTarget.id);
                    if (nodeToUpdate) {
                        nodeToUpdate.zIndex = newZIndex;
                        nodeToUpdate.element.style.zIndex = newZIndex;
                    }
                }
            });
        }
    } else if (type === 'custom-element') {
        // If this custom element contains editable text, provide an 'Edit text' quick action
        const customTextWrapper = currentContextMenuTarget.querySelector('.custom-element-text');
        const customTextarea = currentContextMenuTarget.querySelector('textarea');
        if (customTextWrapper || customTextarea) {
            const editCustomTextBtn = document.createElement('div');
            editCustomTextBtn.className = 'context-menu-item';
            editCustomTextBtn.innerHTML = '<i class="fa-solid fa-font"></i><span>Edytuj tekst</span>';
            editCustomTextBtn.onclick = () => {
                if (customTextarea) {
                    customTextarea.focus();
                    if (typeof customTextarea.setSelectionRange === 'function') {
                        customTextarea.setSelectionRange(0, customTextarea.value.length);
                    }
                } else if (customTextWrapper && typeof window.enableTextEditing === 'function') {
                    window.enableTextEditing(customTextWrapper);
                }
                hideContextMenu();
            };
            contextMenu.appendChild(editCustomTextBtn);
        }
        const copyBtn = document.createElement('div');
        copyBtn.innerHTML = '<i class="fa-solid fa-copy"></i><span>Kopiuj</span>';
        copyBtn.onclick = () => {
            // Find the node data for this custom element
            const nodeEl = currentContextMenuTarget.closest('.node');
            const nodeId = nodeEl.id;
            const nodeData = nodes.find(n => n.id === nodeId);
            
            if (nodeData && nodeData.customElements) {
                const elementId = currentContextMenuTarget.id;
                const elementData = nodeData.customElements.find(el => el.id === elementId);
                
                if (elementData) {
                    // Use the new global clipboard system
                    if (typeof window.globalClipboard !== 'undefined') {
                        window.globalClipboard.copy(elementData, window.globalClipboard.getTypes().CUSTOM_ELEMENT, 'context-menu');
                        showToast('Element skopiowany do schowka', 'info');
                    } else {
                        // Fallback to old method
                        window.copiedCustomElement = JSON.parse(JSON.stringify(elementData));
                        showToast('Element skopiowany do schowka', 'info');
                    }
                }
            }
            hideContextMenu();
        };
        contextMenu.appendChild(copyBtn);

        const deleteBtn = document.createElement('div');
        deleteBtn.innerHTML = '<i class="fa-solid fa-trash"></i><span>Usuń element</span>';
        deleteBtn.className = 'delete-option context-menu-item';
        deleteBtn.onclick = () => {
            // Find the node data for this custom element
            const nodeEl = currentContextMenuTarget.closest('.node');
            const nodeId = nodeEl.id;
            const nodeData = nodes.find(n => n.id === nodeId);
            
            if (nodeData && nodeData.customElements) {
                const elementId = currentContextMenuTarget.id;
                if (window.undoRedoManager && window.DeleteCustomElementCommand) {
                    const delCmd = new window.DeleteCustomElementCommand(nodeData.id, elementId);
                    window.undoRedoManager.execute(delCmd);
                } else {
                    nodeData.customElements = nodeData.customElements.filter(el => el.id !== elementId);
                    currentContextMenuTarget.remove();
                    if (typeof saveNodeData === 'function') saveNodeData();
                }
                showToast('Element usunięty', 'info');
            }
            hideContextMenu();
        };
        contextMenu.appendChild(deleteBtn);
    } else if (type === 'canvas') {
        // Add "Add Node" option
        const addNodeBtn = document.createElement('div');
        addNodeBtn.className = 'context-menu-item';
        addNodeBtn.innerHTML = '<i class="fa-solid fa-plus"></i><span>Dodaj nowy węzeł</span>';
        addNodeBtn.onclick = () => addNodeFromContextMenu(window.createNode, window.screenToWorld);
        contextMenu.appendChild(addNodeBtn);

        // Add paste option for nodes (use only global clipboard)
        const hasNodeInClipboard = typeof window.globalClipboard !== 'undefined' && 
                                  window.globalClipboard.hasType(window.globalClipboard.getTypes().NODE);

        const pasteNodeBtn = document.createElement('div');
        pasteNodeBtn.className = 'context-menu-item';
        pasteNodeBtn.innerHTML = '<i class="fa-solid fa-paste"></i><span>Wklej (węzeł)</span>';

        // Check if paste is possible
        const canPaste = hasNodeInClipboard;
        if (!canPaste) {
            pasteNodeBtn.classList.add('disabled');
            pasteNodeBtn.style.opacity = '0.5';
            pasteNodeBtn.style.cursor = 'not-allowed';
        } else {
            pasteNodeBtn.onclick = () => {
                // Get the node data from clipboard via helper
                let nodesToPaste = [];
                if (typeof window.peekNodes === 'function') {
                    nodesToPaste = window.peekNodes();
                } else if (typeof window.globalClipboard !== 'undefined' && window.globalClipboard.hasType(window.globalClipboard.getTypes().NODE)) {
                    const clipboardData = window.globalClipboard.peek();
                    nodesToPaste = (clipboardData && clipboardData.elements) ? clipboardData.elements : [];
                }
                
                if (nodesToPaste && nodesToPaste.length > 0) {
                    console.log('Canvas paste: Found nodes to paste:', nodesToPaste.length, nodesToPaste);
                    
                    // Convert client coordinates to world coordinates
                    const worldPos = window.screenToWorld(x, y);
                    
                    // Create paste command through undo/redo system
                    if (typeof window.undoRedoManager !== 'undefined') {
                        console.log('Creating PasteNodesCommand...');
                        const pasteCommand = new window.PasteNodesCommand(nodesToPaste, worldPos, window.nodes);
                        console.log('Executing PasteNodesCommand through UndoRedoManager...');
                        window.undoRedoManager.execute(pasteCommand);
                        console.log('Command executed, clearing selection...');
                        
                        // Clear selection and select newly pasted nodes
                        clearSelection();
                        if (pasteCommand.createdNodes && pasteCommand.createdNodes.length > 0) {
                            console.log('Selecting newly created nodes:', pasteCommand.createdNodes);
                            pasteCommand.createdNodes.forEach(node => {
                                const element = document.getElementById(node.id);
                                if (element) {
                                    selectNode(element);
                                } else {
                                    console.warn('Created node element not found:', node.id);
                                }
                            });
                            showToast(`Wklejono ${pasteCommand.createdNodes.length} węzłów`, 'info');
                        } else {
                            console.warn('No nodes were created during paste operation');
                            showToast('Nie udało się wkleić węzłów', 'error');
                        }
                    } else {
                        console.error('UndoRedoManager not found');
                        showToast('Błąd podczas wklejania: brak menedżera operacji', 'error');
                    }
                }
                hideContextMenu();
            };
        }
        contextMenu.appendChild(pasteNodeBtn);
    }

    // Dodaj opcję "Zbadaj element" na końcu, jeśli jesteśmy w trybie deweloperskim
    if (isDevMode) {
        if (contextMenu.children.length > 0) {
            const separator = document.createElement('div');
            separator.className = 'context-menu-separator';
            contextMenu.appendChild(separator);
        }
        const inspectBtn = document.createElement('div');
        inspectBtn.textContent = 'Zbadaj element';
        inspectBtn.onclick = () => {
            ipcRenderer.send('inspect-element', { x, y });
            hideContextMenu();
        };
        contextMenu.appendChild(inspectBtn);
    }

    // Temporarily display the menu off-screen to get its dimensions
    contextMenu.style.visibility = 'hidden';
    contextMenu.style.display = 'block';
    const menuWidth = contextMenu.offsetWidth;
    const menuHeight = contextMenu.offsetHeight;
    contextMenu.style.display = 'none';
    contextMenu.style.visibility = 'visible';

    // Adjust position to fit within the viewport
    let adjustedX = x;
    let adjustedY = y;

    if (x + menuWidth > window.innerWidth) {
        adjustedX = window.innerWidth - menuWidth - 5; // Subtract 5 for some padding
    }

    if (y + menuHeight > window.innerHeight) {
        adjustedY = window.innerHeight - menuHeight - 5; // Subtract 5 for some padding
    }

    contextMenu.style.left = `${adjustedX}px`;
    contextMenu.style.top = `${adjustedY}px`;
    contextMenu.style.display = 'block';
}

function addNodeFromContextMenu(createNodeFunc, screenToWorldFunc) {
    if (!currentContextMenuTarget || typeof currentContextMenuTarget.x === 'undefined') return;
    const worldCoords = screenToWorldFunc(currentContextMenuTarget.x, currentContextMenuTarget.y);
    // If undo/redo manager and CreateNodeCommand exists, use it so the action is undoable
    if (window.CreateNodeCommand && window.undoRedoManager) {
        const cmd = new window.CreateNodeCommand(worldCoords.x, worldCoords.y);
        window.undoRedoManager.execute(cmd);
        try {
            if (cmd.createdNode && cmd.createdNode.id) {
                clearSelection();
                const el = document.getElementById(cmd.createdNode.id);
                if (el) selectNode(el);
            }
        } catch (e) {}
    } else {
        createNodeFunc(worldCoords.x, worldCoords.y);
    }
    hideContextMenu();
}

function hideContextMenu() {
    if (contextMenu) {
        contextMenu.style.display = 'none';
    }
    currentContextMenuTarget = null;
    currentContextMenuCustomElementTarget = null;
}

// Pusta funkcja, aby uniknąć błędów - pasek narzędzi został usunięty
function showLayoutToolbar(nodeEl) {}

function hideLayoutToolbar() {}

function toggleLayoutEditingFromContextMenu() {
    if (!currentContextMenuTarget) return;
    const nodeEl = currentContextMenuTarget;
    const isEditing = nodeEl.classList.toggle('layout-editing');

    if (!isEditing) {
        const selectedCustom = nodeEl.querySelector('.custom-element.selected');
        if (selectedCustom) {
            selectedCustom.classList.remove('selected');
            hideCustomElementStyleEditor();
        }
    }
    hideContextMenu();
}

// --- Edytor Notatek ---
function openNoteEditorFromContextMenu() {
    openNoteEditorForNode(currentContextMenuTarget);
    hideContextMenu();
}

function openNoteEditorForNode(nodeEl) {
    if (!nodeEl) return;
    const nodeData = nodes.find(n => n.id === nodeEl.id);
    if (!nodeData) return;
    const nodeId = nodeData.id;
    if (openNoteEditors[nodeId]) {
        const existingEditor = openNoteEditors[nodeId];
        existingEditor.style.zIndex = ++highestZIndex;
        existingEditor.classList.add('editor-focus-flash');
        setTimeout(() => existingEditor.classList.remove('editor-focus-flash'), 500);
        return;
    }
    const editorEl = document.createElement('div');
    editorEl.className = 'note-editor';
    editorEl.innerHTML = `
        <div class="note-editor-header">
            <span>Edytor tekstu</span>
            <span class="note-editor-close">&times;</span>
        </div>
        <div class="note-editor-toolbar">
            <div class="toolbar-group">
                <div class="toolbar-dropdown">
                    <select data-command="formatBlock" title="Styl">
                        <option value="p">Normalny tekst</option>
                        <option value="h1">Nagłówek 1</option>
                        <option value="h2">Nagłówek 2</option>
                        <option value="h3">Nagłówek 3</option>
                        <option value="blockquote">Cytat</option>
                        <option value="pre">Kod</option>
                    </select>
                </div>
                <div class="toolbar-dropdown">
                    <select data-command="fontName" title="Czcionka">
                        <option value="Arial">Arial</option>
                        <option value="Times New Roman">Times New Roman</option>
                        <option value="Courier New">Courier New</option>
                        <option value="Georgia">Georgia</option>
                        <option value="Verdana">Verdana</option>
                    </select>
                </div>
                <div class="toolbar-dropdown">
                    <select data-command="fontSize" title="Rozmiar">
                        <option value="1">8pt</option>
                        <option value="2">10pt</option>
                        <option value="3">12pt</option>
                        <option value="4">14pt</option>
                        <option value="5">18pt</option>
                        <option value="6">24pt</option>
                        <option value="7">36pt</option>
                    </select>
                </div>
            </div>
            <div class="toolbar-separator"></div>
            <div class="toolbar-group">
                <button data-command="bold" data-tooltip="Pogrubienie" class="editor-btn">
                    <i class="fa-solid fa-bold"></i>
                </button>
                <button data-command="italic" data-tooltip="Kursywa" class="editor-btn">
                    <i class="fa-solid fa-italic"></i>
                </button>
                <button data-command="underline" data-tooltip="Podkreślenie" class="editor-btn">
                    <i class="fa-solid fa-underline"></i>
                </button>
                <button data-command="strikeThrough" data-tooltip="Przekreślenie" class="editor-btn">
                    <i class="fa-solid fa-strikethrough"></i>
                </button>
            </div>
            <div class="toolbar-separator"></div>
            <div class="toolbar-group">
                <button class="color-picker-button" data-tooltip="Kolor tekstu">
                    <input type="color" data-command="foreColor">
                    <div class="color-preview"></div>
                </button>
                <button class="color-picker-button" data-tooltip="Kolor tła">
                    <input type="color" data-command="hiliteColor">
                    <div class="color-preview" style="background-color: yellow;"></div>
                </button>
            </div>
            <div class="toolbar-separator"></div>
            <div class="toolbar-group">
                <button data-command="justifyLeft" data-tooltip="Wyrównaj do lewej" class="editor-btn">
                    <i class="fa-solid fa-align-left"></i>
                </button>
                <button data-command="justifyCenter" data-tooltip="Wyśrodkuj" class="editor-btn">
                    <i class="fa-solid fa-align-center"></i>
                </button>
                <button data-command="justifyRight" data-tooltip="Wyrównaj do prawej" class="editor-btn">
                    <i class="fa-solid fa-align-right"></i>
                </button>
                <button data-command="justifyFull" data-tooltip="Wyjustuj" class="editor-btn">
                    <i class="fa-solid fa-align-justify"></i>
                </button>
            </div>
            <div class="toolbar-separator"></div>
            <div class="toolbar-group">
                <button data-command="insertUnorderedList" data-tooltip="Lista punktowana" class="editor-btn">
                    <i class="fa-solid fa-list-ul"></i>
                </button>
                <button data-command="insertOrderedList" data-tooltip="Lista numerowana" class="editor-btn">
                    <i class="fa-solid fa-list-ol"></i>
                </button>
                <button data-command="indent" data-tooltip="Zwiększ wcięcie" class="editor-btn">
                    <i class="fa-solid fa-indent"></i>
                </button>
                <button data-command="outdent" data-tooltip="Zmniejsz wcięcie" class="editor-btn">
                    <i class="fa-solid fa-outdent"></i>
                </button>
            </div>
            <div class="toolbar-separator"></div>
            <div class="toolbar-group">
                <button data-command="createLink" data-tooltip="Wstaw link" class="editor-btn">
                    <i class="fa-solid fa-link"></i>
                </button>
                <button data-command="insertImage" data-tooltip="Wstaw obrazek" class="editor-btn">
                    <i class="fa-solid fa-image"></i>
                </button>
                <button data-command="insertTable" data-tooltip="Wstaw tabelę" class="editor-btn">
                    <i class="fa-solid fa-table"></i>
                </button>
                <button data-command="insertCode" data-tooltip="Wstaw blok kodu" class="editor-btn">
                    <i class="fa-solid fa-code"></i>
                </button>
                <button data-command="insertQuote" data-tooltip="Wstaw cytat" class="editor-btn">
                    <i class="fa-solid fa-quote-right"></i>
                </button>
            </div>
        </div>
        <div class="note-editor-content">
            <div class="note-editor-body" contenteditable="true"></div>
        </div>
        <div class="note-editor-footer">
            <div class="editor-status">
                <span class="word-count">0 słów</span>
            </div>
            <div class="editor-actions">
                <button class="discard-changes-btn">Anuluj</button>
                <button class="save-note-btn primary">Zapisz</button>
            </div>
        </div>
    `;
    
    // Add drag functionality
    const header = editorEl.querySelector('.note-editor-header');
    header.style.cursor = 'move';
    
    header.addEventListener('mousedown', (e) => {
        if (e.target.classList.contains('note-editor-close')) return;
        e.preventDefault();
        
        editorEl.style.zIndex = ++highestZIndex;
        editorEl.classList.add('dragging');
        
        const startX = e.clientX;
        const startY = e.clientY;
        const startLeft = editorEl.offsetLeft;
        const startTop = editorEl.offsetTop;
        
        const onDrag = (moveEvent) => {
            const dx = moveEvent.clientX - startX;
            const dy = moveEvent.clientY - startY;
            
            let newLeft = startLeft + dx;
            let newTop = startTop + dy;
            
            const maxX = window.innerWidth - editorEl.offsetWidth;
            const maxY = window.innerHeight - editorEl.offsetHeight;
            
            newLeft = Math.max(0, Math.min(newLeft, maxX));
            newTop = Math.max(0, Math.min(newTop, maxY));
            
            editorEl.style.left = `${newLeft}px`;
            editorEl.style.top = `${newTop}px`;
        };
        
        const onStopDrag = () => {
            editorEl.classList.remove('dragging');
            document.removeEventListener('mousemove', onDrag);
            document.removeEventListener('mouseup', onStopDrag);
        };
        
        document.addEventListener('mousemove', onDrag);
        document.addEventListener('mouseup', onStopDrag);
    });
    
    const editorBody = editorEl.querySelector('.note-editor-body');
    editorBody.innerHTML = nodeData.note;

    // Add drag and drop support for images
    editorBody.addEventListener('dragover', (e) => {
        e.preventDefault();
        editorBody.style.backgroundColor = '#2a2a2a';
    });

    editorBody.addEventListener('dragleave', (e) => {
        e.preventDefault();
        editorBody.style.backgroundColor = '#1e1e1e';
    });

    editorBody.addEventListener('drop', (e) => {
        e.preventDefault();
        editorBody.style.backgroundColor = '#1e1e1e';

        // Handle dropped files
        if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
            Array.from(e.dataTransfer.files).forEach(file => {
                if (file.type.startsWith('image/')) {
                    // Save cursor position
                    const selection = window.getSelection();
                    const range = selection.getRangeAt(0);
                    const cursorPosition = range.cloneRange();

                    // Create a FileReader to handle the image
                    const reader = new FileReader();
                    reader.onload = (readerEvent) => {
                        const img = document.createElement('img');
                        img.src = readerEvent.target.result;
                        img.style.maxWidth = '100%';
                        img.style.height = 'auto';

                        const container = document.createElement('div');
                        container.className = 'image-container';
                        container.appendChild(img);

                        // Add image toolbar
                        const toolbar = document.createElement('div');
                        toolbar.className = 'image-toolbar';
                        toolbar.innerHTML = `
                            <button title="Zmień rozmiar" data-action="resize">
                                <i class="fa-solid fa-expand"></i>
                            </button>
                            <button title="Wyśrodkuj" data-action="center">
                                <i class="fa-solid fa-align-center"></i>
                            </button>
                            <button title="Usuń" data-action="remove">
                                <i class="fa-solid fa-trash"></i>
                            </button>
                        `;

                        container.appendChild(toolbar);

                        // Add toolbar button handlers
                        toolbar.addEventListener('click', (e) => {
                            const button = e.target.closest('button');
                            if (!button) return;
                            
                            const action = button.dataset.action;
                            switch(action) {
                                case 'resize':
                                    const width = prompt('Wprowadź szerokość obrazka (w pikselach lub procentach):', img.style.width || '100%');
                                    if (width) {
                                        img.style.width = width.includes('%') ? width : `${width}px`;
                                        img.style.height = 'auto';
                                    }
                                    break;
                                case 'center':
                                    container.style.textAlign = container.style.textAlign === 'center' ? '' : 'center';
                                    break;
                                case 'remove':
                                    if (confirm('Czy na pewno chcesz usunąć ten obrazek?')) {
                                        container.remove();
                                    }
                                    break;
                            }
                        });

                        // Insert at cursor position
                        cursorPosition.insertNode(container);
                        cursorPosition.collapse(false);
                        selection.removeAllRanges();
                        selection.addRange(cursorPosition);
                    };
                    reader.readAsDataURL(file);
                }
            });
        } else if (e.dataTransfer.getData('text/html')) {
            // Handle HTML content (like images dragged from web pages)
            const html = e.dataTransfer.getData('text/html');
            const div = document.createElement('div');
            div.innerHTML = html;
            const images = div.getElementsByTagName('img');
            
            if (images.length > 0) {
                Array.from(images).forEach(img => {
                    const container = document.createElement('div');
                    container.className = 'image-container';
                    
                    // Create a new img element with the src
                    const newImg = document.createElement('img');
                    newImg.src = img.src;
                    newImg.style.maxWidth = '100%';
                    newImg.style.height = 'auto';
                    container.appendChild(newImg);
                    
                    // Add image toolbar
                    const toolbar = document.createElement('div');
                    toolbar.className = 'image-toolbar';
                    toolbar.innerHTML = `
                        <button title="Zmień rozmiar" data-action="resize">
                            <i class="fa-solid fa-expand"></i>
                        </button>
                        <button title="Wyśrodkuj" data-action="center">
                            <i class="fa-solid fa-align-center"></i>
                        </button>
                        <button title="Usuń" data-action="remove">
                            <i class="fa-solid fa-trash"></i>
                        </button>
                    `;
                    
                    container.appendChild(toolbar);
                    
                    // Add toolbar button handlers
                    toolbar.addEventListener('click', (e) => {
                        const button = e.target.closest('button');
                        if (!button) return;
                        
                        const action = button.dataset.action;
                        switch(action) {
                            case 'resize':
                                const width = prompt('Wprowadź szerokość obrazka (w pikselach lub procentach):', newImg.style.width || '100%');
                                if (width) {
                                    newImg.style.width = width.includes('%') ? width : `${width}px`;
                                    newImg.style.height = 'auto';
                                }
                                break;
                            case 'center':
                                container.style.textAlign = container.style.textAlign === 'center' ? '' : 'center';
                                break;
                            case 'remove':
                                if (confirm('Czy na pewno chcesz usunąć ten obrazek?')) {
                                    container.remove();
                                }
                                break;
                        }
                    });

                    // Insert at cursor position
                    const selection = window.getSelection();
                    const range = selection.getRangeAt(0);
                    range.insertNode(container);
                    range.collapse(false);
                });
            }
        }
    });
    
    // Content handling and formatting improvements
    const sanitizeHtml = (html) => {
        const div = document.createElement('div');
        div.innerHTML = html;
        
        // Remove all script tags
        div.querySelectorAll('script').forEach(el => el.remove());
        
        // Clean up spans and normalize styling
        div.querySelectorAll('span').forEach(span => {
            // If span has no attributes or only style, and no meaningful style properties
            if ((span.attributes.length === 0) || 
                (span.attributes.length === 1 && span.style.length === 0)) {
                // Replace span with its contents
                span.replaceWith(...span.childNodes);
            }
        });
        
        // Convert old font tags to spans with proper styling
        div.querySelectorAll('font').forEach(font => {
            const span = document.createElement('span');
            if (font.color) span.style.color = font.color;
            if (font.face) span.style.fontFamily = font.face;
            if (font.size) {
                const sizes = ['8pt', '10pt', '12pt', '14pt', '18pt', '24pt', '36pt'];
                span.style.fontSize = sizes[parseInt(font.size) - 1] || '12pt';
            }
            span.innerHTML = font.innerHTML;
            font.replaceWith(span);
        });
        
        return div.innerHTML;
    };

    // Handle paste events to clean up content
    editorBody.addEventListener('paste', (e) => {
        e.preventDefault();
        
        let content = '';
        
        // Handle different clipboard data formats
        if (e.clipboardData.types.includes('text/html')) {
            content = e.clipboardData.getData('text/html');
            content = sanitizeHtml(content);
        } else if (e.clipboardData.types.includes('text/plain')) {
            content = e.clipboardData.getData('text/plain');
            content = content.replace(/\n/g, '<br>');
        }
        
        // Insert at cursor position
        const selection = window.getSelection();
        if (!selection.rangeCount) return;
        
        const range = selection.getRangeAt(0);
        range.deleteContents();
        
        const div = document.createElement('div');
        div.innerHTML = content;
        
        // Insert each child node
        const fragment = document.createDocumentFragment();
        while (div.firstChild) {
            fragment.appendChild(div.firstChild);
        }
        
        range.insertNode(fragment);
        range.collapse(false);
    });

    // Handle keyboard shortcuts
    editorBody.addEventListener('keydown', (e) => {
        if (e.key === 'Tab') {
            e.preventDefault();
            document.execCommand('insertHTML', false, '&emsp;');
        }
        
        // Common keyboard shortcuts
        if (e.ctrlKey || e.metaKey) {
            switch (e.key.toLowerCase()) {
                case 'b':
                    e.preventDefault();
                    document.execCommand('bold', false);
                    break;
                case 'i':
                    e.preventDefault();
                    document.execCommand('italic', false);
                    break;
                case 'u':
                    e.preventDefault();
                    document.execCommand('underline', false);
                    break;
            }
        }
    });

    // Word count functionality
    const updateWordCount = () => {
        const text = editorBody.innerText || '';
        const wordCount = text.trim().split(/\s+/).filter(word => word.length > 0).length;
        editorEl.querySelector('.word-count').textContent = `${wordCount} ${wordCount === 1 ? 'słowo' : 'słów'}`;
    };
    
    editorBody.addEventListener('input', updateWordCount);
    updateWordCount();
    
    // Automatically add paragraph tags to bare text
    editorBody.addEventListener('input', (e) => {
        const selection = window.getSelection();
        if (!selection.rangeCount) return;
        
        const range = selection.getRangeAt(0);
        const container = range.commonAncestorContainer;
        
        // If we're directly in the editor body (not in a paragraph or other block element)
        if (container === editorBody) {
            const text = container.textContent;
            if (text && !container.querySelector('p')) {
                document.execCommand('formatBlock', false, 'p');
            }
        }
    });

    // Close button
    editorEl.querySelector('.note-editor-close').onclick = () => {
        editorEl.remove();
        delete openNoteEditors[nodeId];
    };
    
    // Cancel button
    editorEl.querySelector('.discard-changes-btn').onclick = () => {
        if (editorBody.innerHTML !== nodeData.note) {
            if (confirm('Masz niezapisane zmiany. Czy na pewno chcesz zamknąć edytor?')) {
                editorEl.remove();
                delete openNoteEditors[nodeId];
            }
        } else {
            editorEl.remove();
            delete openNoteEditors[nodeId];
        }
    };
    
    // Save button
    editorEl.querySelector('.save-note-btn').onclick = () => {
        nodeData.note = editorBody.innerHTML;
        const noteIcon = nodeData.element.querySelector('.node-note-icon');
        noteIcon.style.display = nodeData.note ? 'block' : 'none';
        // Show save confirmation
        const status = editorEl.querySelector('.editor-status');
        const savedSpan = document.createElement('span');
        savedSpan.textContent = 'Zapisano';
        savedSpan.style.color = '#4caf50';
        savedSpan.style.marginLeft = '10px';
        status.appendChild(savedSpan);
        setTimeout(() => savedSpan.remove(), 2000);
    };
    
    // Toolbar event handling
    editorEl.querySelector('.note-editor-toolbar').addEventListener('mousedown', (e) => {
        e.preventDefault();
        const button = e.target.closest('button, select, input');
        if (!button) return;
        
        const command = button.dataset.command;
        if (!command) return;

        editorBody.focus();

        switch (command) {
            case 'createLink':
                const url = prompt('Wprowadź URL linku:', 'http://');
                if (url) document.execCommand(command, false, url);
                break;

            case 'insertQuote':
                const quote = prompt('Wprowadź cytat:', '');
                if (quote) {
                    const author = prompt('Autor cytatu (opcjonalnie):', '');
                    const source = prompt('Źródło cytatu (opcjonalnie):', '');
                    
                    const quoteHtml = `
                        <blockquote class="fancy-quote">
                            <div class="quote-content">${quote}</div>
                            ${author ? `<footer class="quote-footer">
                                <cite class="quote-author">${author}</cite>
                                ${source ? `<span class="quote-source">${source}</span>` : ''}
                            </footer>` : ''}
                        </blockquote>
                    `;
                    document.execCommand('insertHTML', false, quoteHtml);
                }
                break;
            case 'insertImage':
                const insertImage = (file) => {
                    const reader = new FileReader();
                    reader.onload = (e) => {
                        const img = document.createElement('img');
                        img.src = e.target.result;
                        img.style.maxWidth = '100%';
                        img.style.height = 'auto';
                        
                        const container = document.createElement('div');
                        container.className = 'image-container';
                        container.appendChild(img);
                        
                        // Add image toolbar
                        const toolbar = document.createElement('div');
                        toolbar.className = 'image-toolbar';
                        toolbar.innerHTML = `
                            <button title="Zmień rozmiar" data-action="resize">
                                <i class="fa-solid fa-expand"></i>
                            </button>
                            <button title="Wyśrodkuj" data-action="center">
                                <i class="fa-solid fa-align-center"></i>
                            </button>
                            <button title="Usuń" data-action="remove">
                                <i class="fa-solid fa-trash"></i>
                            </button>
                        `;
                        
                        container.appendChild(toolbar);
                        
                        // Add toolbar button handlers
                        toolbar.addEventListener('click', (e) => {
                            const button = e.target.closest('button');
                            if (!button) return;
                            
                            const action = button.dataset.action;
                            switch(action) {
                                case 'resize':
                                    const width = prompt('Wprowadź szerokość obrazka (w pikselach lub procentach):', img.style.width || '100%');
                                    if (width) {
                                        img.style.width = width.includes('%') ? width : `${width}px`;
                                        img.style.height = 'auto';
                                    }
                                    break;
                                case 'center':
                                    container.style.textAlign = container.style.textAlign === 'center' ? '' : 'center';
                                    break;
                                case 'remove':
                                    if (confirm('Czy na pewno chcesz usunąć ten obrazek?')) {
                                        container.remove();
                                    }
                                    break;
                            }
                        });
                        
                        const range = window.getSelection().getRangeAt(0);
                        range.insertNode(container);
                        range.collapse(false);
                    };
                    reader.readAsDataURL(file);
                };
                
                // Create a hidden file input
                const fileInput = document.createElement('input');
                fileInput.type = 'file';
                fileInput.accept = 'image/*';
                fileInput.style.display = 'none';
                document.body.appendChild(fileInput);
                
                fileInput.addEventListener('change', (e) => {
                    const file = e.target.files[0];
                    if (file) {
                        insertImage(file);
                    }
                    fileInput.remove();
                }, { once: true });
                
                fileInput.click();
                break;
            case 'insertTable':
                const rows = prompt('Liczba wierszy:', '3');
                const cols = prompt('Liczba kolumn:', '3');
                if (rows && cols) {
                    let table = `
                        <div class="table-container">
                            <div class="table-toolbar">
                                <button title="Dodaj wiersz przed" data-action="addRowBefore">
                                    <i class="fa-solid fa-plus"></i> Wiersz przed
                                </button>
                                <button title="Dodaj wiersz po" data-action="addRowAfter">
                                    <i class="fa-solid fa-plus"></i> Wiersz po
                                </button>
                                <button title="Dodaj kolumnę przed" data-action="addColBefore">
                                    <i class="fa-solid fa-plus"></i> Kolumna przed
                                </button>
                                <button title="Dodaj kolumnę po" data-action="addColAfter">
                                    <i class="fa-solid fa-plus"></i> Kolumna po
                                </button>
                                <button title="Usuń wiersz" data-action="deleteRow">
                                    <i class="fa-solid fa-minus"></i> Usuń wiersz
                                </button>
                                <button title="Usuń kolumnę" data-action="deleteCol">
                                    <i class="fa-solid fa-minus"></i> Usuń kolumnę
                                </button>
                            </div>
                            <table border="1" style="width:100%">
                                <thead>
                                    <tr>${'<th>Nagłówek</th>'.repeat(cols)}</tr>
                                </thead>
                                <tbody>
                                    ${Array(parseInt(rows)).fill().map(() => 
                                        `<tr>${'<td>Komórka</td>'.repeat(cols)}</tr>`
                                    ).join('')}
                                </tbody>
                            </table>
                        </div>
                    `;
                    
                    // Insert table
                    document.execCommand('insertHTML', false, table);
                    
                    // Add event listeners for table toolbar
                    const tableContainer = editorBody.querySelector('.table-container:last-of-type');
                    if (tableContainer) {
                        const toolbar = tableContainer.querySelector('.table-toolbar');
                        toolbar.addEventListener('click', (e) => {
                            const button = e.target.closest('button');
                            if (!button) return;
                            
                            const table = tableContainer.querySelector('table');
                            const cell = table.querySelector('td:focus, th:focus');
                            if (!cell) {
                                alert('Najpierw zaznacz komórkę w tabeli');
                                return;
                            }
                            
                            const row = cell.parentElement;
                            const cellIndex = Array.from(row.cells).indexOf(cell);
                            const rowIndex = Array.from(row.parentElement.children).indexOf(row);
                            
                            switch (button.dataset.action) {
                                case 'addRowBefore':
                                case 'addRowAfter':
                                    const newRow = document.createElement('tr');
                                    for (let i = 0; i < row.cells.length; i++) {
                                        newRow.insertCell().textContent = 'Komórka';
                                    }
                                    row.parentElement.insertBefore(newRow, 
                                        button.dataset.action === 'addRowBefore' ? row : row.nextSibling);
                                    break;
                                    
                                case 'addColBefore':
                                case 'addColAfter':
                                    const rows = table.rows;
                                    for (let i = 0; i < rows.length; i++) {
                                        const newCell = document.createElement(i === 0 ? 'th' : 'td');
                                        newCell.textContent = i === 0 ? 'Nagłówek' : 'Komórka';
                                        rows[i].insertBefore(newCell, 
                                            button.dataset.action === 'addColBefore' 
                                                ? rows[i].cells[cellIndex] 
                                                : rows[i].cells[cellIndex].nextSibling);
                                    }
                                    break;
                                    
                                case 'deleteRow':
                                    if (table.rows.length > 2) {
                                        row.remove();
                                    }
                                    break;
                                    
                                case 'deleteCol':
                                    if (row.cells.length > 1) {
                                        for (let i = 0; i < table.rows.length; i++) {
                                            table.rows[i].deleteCell(cellIndex);
                                        }
                                    }
                                    break;
                            }
                        });
                    }
                }
                break;
                
            case 'insertCode':
                const language = prompt('Wybierz język programowania:', 'javascript');
                if (language) {
                    const codeBlock = `
                        <pre class="code-block" data-language="${language}">
                            <div class="code-header">
                                <span class="code-language">${language}</span>
                                <div class="code-actions">
                                    <button title="Kopiuj" data-action="copy">
                                        <i class="fa-solid fa-copy"></i>
                                    </button>
                                </div>
                            </div>
                            <code contenteditable="true">// Wpisz kod tutaj</code>
                        </pre>
                    `;
                    document.execCommand('insertHTML', false, codeBlock);
                    
                    // Add event listeners for code block
                    const codeContainer = editorBody.querySelector('.code-block:last-of-type');
                    if (codeContainer) {
                        const copyBtn = codeContainer.querySelector('button[data-action="copy"]');
                        copyBtn.addEventListener('click', () => {
                            const code = codeContainer.querySelector('code').textContent;
                            navigator.clipboard.writeText(code).then(() => {
                                copyBtn.innerHTML = '<i class="fa-solid fa-check"></i>';
                                setTimeout(() => {
                                    copyBtn.innerHTML = '<i class="fa-solid fa-copy"></i>';
                                }, 2000);
                            });
                        });
                    }
                }
                break;
            case 'foreColor':
            case 'hiliteColor':
                // Color pickers are handled by their input event
                break;
            case 'formatBlock':
                document.execCommand(command, false, `<${button.value}>`);
                break;
            default:
                document.execCommand(command, false, button.value || null);
        }

        // Update active state for buttons
        if (button.classList.contains('editor-btn')) {
            button.classList.toggle('active', document.queryCommandState(command));
        }
    });

    // Handle color picker changes
    editorEl.querySelectorAll('input[type="color"]').forEach(input => {
        input.addEventListener('input', (e) => {
            const command = e.target.dataset.command;
            document.execCommand(command, false, e.target.value);
            e.target.parentElement.querySelector('.color-preview').style.backgroundColor = e.target.value;
        });
    });

    // Track selection changes to update button states
    document.addEventListener('selectionchange', () => {
        if (!document.activeElement || !editorEl.contains(document.activeElement)) return;
        
        editorEl.querySelectorAll('.editor-btn[data-command]').forEach(button => {
            const command = button.dataset.command;
            if (command && document.queryCommandState) {
                button.classList.toggle('active', document.queryCommandState(command));
            }
        });
    });
    
    document.body.appendChild(editorEl);
    openNoteEditors[nodeId] = editorEl;
    editorEl.style.zIndex = ++highestZIndex;
    const nodeRect = nodeEl.getBoundingClientRect();
    editorEl.style.left = `${nodeRect.right + 10}px`;
    editorEl.style.top = `${nodeRect.top}px`;
    editorEl.style.display = 'flex';
    
    // Focus the editor
    editorBody.focus();
}

// --- Edytor Stylów Węzła ---
function createStyleEditor() {
    // Create a pinned right-side style panel to replace floating popup editors.
    styleEditor = document.createElement('div');
    styleEditor.className = 'style-editor pinned';
    styleEditor.id = 'node-style-editor';
    // Keep the same inner structure so existing code can bind to inputs
    styleEditor.innerHTML = `
        <div class="style-editor-header"><span>Styl węzła</span><span class="style-editor-close">&times;</span></div>
        <div class="style-editor-content" data-section-container>
            <div class="control-category" data-section="background">
                <div class="control-category-title">Tło</div>
                <div class="custom-style-editor-row custom-style-editor-row-full-width"><label>Kolor:</label><input type="color" data-style="backgroundColor"></div>
                <div class="custom-style-editor-row custom-style-editor-row-full-width"><label>Typ:</label><select data-style="backgroundType">
                    <option value="image">Obraz</option>
                    <option value="color">Kolor</option>
                </select></div>
                <div class="style-editor-full-width-btn" data-style-section="image-remover" style="display: none;"><button>Usuń obraz tła</button></div>
            </div>
            <div class="control-category" data-section="border">
                <div class="control-category-title">Ramka</div>
                <div class="custom-style-editor-row custom-style-editor-row-full-width"><label>Kolor:</label><input type="color" data-style="borderColor"></div>
                <div class="custom-style-editor-row custom-style-editor-row-full-width"><label>Grubość:</label><input type="number" min="0" max="15" step="1" data-style="borderWidth"></div>
                <div class="custom-style-editor-row custom-style-editor-row-full-width"><label>Styl:</label><select data-style="borderStyle">
                    <option value="none">Brak ramki</option>
                    <option value="solid">Ciągła</option>
                    <option value="dashed">Kreskowana</option>
                    <option value="dotted">Kropkowana</option>
                    <option value="double">Podwójna</option>
                </select></div>
            </div>
            <div class="control-category" data-section="shape">
                <div class="control-category-title">Kształt</div>
                <div class="custom-style-editor-row custom-style-editor-row-full-width"><label>Typ:</label><select data-style="shape">
                    <option value="rectangle">Prostokąt</option>
                    <option value="ellipse">Elipsa</option>
                </select></div>
                <div class="custom-style-editor-row custom-style-editor-row-full-width"><label>Zaokrąglenie:</label><input type="number" min="0" max="50" step="1" data-style="borderRadius"></div>
            </div>
        </div>
    `;

    // Style as a pinned fixed panel on the right side
    styleEditor.style.position = 'fixed';
    styleEditor.style.right = '0';
    styleEditor.style.overflow = 'auto';
    styleEditor.style.zIndex = 1000;

    // Helper to update top/height based on the toolbar and width based on sidebar
    const updateStyleEditorLayout = () => {
        try {
            const toolbarEl = document.getElementById('toolbar');
            let topOffset = 0;
            if (toolbarEl) {
                const rect = toolbarEl.getBoundingClientRect();
                topOffset = Math.round(rect.bottom);
            } else {
                // Fallback to title bar height if toolbar missing
                topOffset = 32;
            }
            styleEditor.style.top = `${topOffset}px`;
            styleEditor.style.height = `calc(100% - ${topOffset}px)`;

            // Prefer to match the custom-element style editor width if it's visible,
            // otherwise match the open sidebar width, else use a default.
            const customElEditor = document.getElementById('custom-element-style-editor');
            const sidebar = document.getElementById('sidebar-view-container');
            let panelWidth = 240; // default slim width (reduced)
            if (customElEditor && customElEditor.style.display !== 'none' && customElEditor.offsetWidth > 0) {
                panelWidth = customElEditor.offsetWidth;
            } else if (sidebar && sidebar.classList.contains('open')) {
                // Use the sidebar's actual width (includes user-resize)
                panelWidth = sidebar.offsetWidth;
            }
            // Clamp width to sensible minimum and maximum
            panelWidth = Math.max(200, Math.min(400, panelWidth));
            styleEditor.style.width = `${panelWidth}px`;
        } catch (e) {
            // ignore layout errors
        }
    };

    // Initial layout
    updateStyleEditorLayout();

    // Expose updater so callers can force a recalculation (fix timing issues)
    styleEditor.updateLayout = updateStyleEditorLayout;
    // Global helper to apply right-pinned layout to other editors
    window.applyPinnedPanelLayout = function(editorEl) {
        if (!editorEl) return;
        try {
            const toolbarEl = document.getElementById('toolbar');
            let topOffset = 0;
            if (toolbarEl) {
                const rect = toolbarEl.getBoundingClientRect();
                topOffset = Math.round(rect.bottom);
            } else {
                topOffset = 32;
            }
            editorEl.style.position = 'fixed';
            editorEl.style.right = '0';
            editorEl.style.top = `${topOffset}px`;
            editorEl.style.height = `calc(100% - ${topOffset}px)`;
            // If node style panel exists use its width, otherwise use sidebar or default
            const nodePanel = document.getElementById('node-style-editor');
            const sidebar = document.getElementById('sidebar-view-container');
            let width = 240;
            if (nodePanel && nodePanel.offsetWidth > 0) {
                width = nodePanel.offsetWidth;
            } else if (sidebar && sidebar.classList.contains('open')) {
                width = sidebar.offsetWidth;
            }
            width = Math.max(200, Math.min(400, width));
            editorEl.style.width = `${width}px`;
            // Custom element style editor should not show native scrollbars by default
            // Keep auto for most editors, but set hidden for the custom element panel
            // Always use auto overflow for pinned editors to keep consistent
            editorEl.style.overflow = 'auto';
            editorEl.style.zIndex = 1000;
        } catch (e) { /* ignore */ }
    };

    // Keep in sync on window resize
    window.addEventListener('resize', updateStyleEditorLayout);
    // Also update other pinned editors when window resizes
    window.addEventListener('resize', () => {
        if (typeof window.applyPinnedPanelLayout === 'function') {
            if (connectionStyleEditor) window.applyPinnedPanelLayout(connectionStyleEditor);
            if (customElementStyleEditor) window.applyPinnedPanelLayout(customElementStyleEditor);
        }
    });

    // Observe sidebar class changes (open/close and width changes via resizer)
    const sidebarNode = document.getElementById('sidebar-view-container');
    if (sidebarNode && typeof MutationObserver !== 'undefined') {
        const mo = new MutationObserver(() => updateStyleEditorLayout());
        mo.observe(sidebarNode, { attributes: true, attributeFilter: ['class', 'style'] });
        // Keep reference so it can be disconnected if needed later
        styleEditor._sidebarMutationObserver = mo;
    }

    document.body.appendChild(styleEditor);
    // Close button hides the panel (but keep it mounted for reuse)
    styleEditor.querySelector('.style-editor-close').onclick = () => hideStyleEditor();
    styleEditor.querySelectorAll('input, select').forEach(input => {
        const storeInitialValue = (e) => {
            const value = (e.target.type === 'range' || e.target.type === 'number') ? parseFloat(e.target.value) : e.target.value;
            styleChangeStartValue = value;
        };

        // Store value on focus or mousedown for sliders
        input.addEventListener('focus', storeInitialValue);
        input.addEventListener('mousedown', (e) => {
            if (e.target.type === 'range' || e.target.type === 'number') {
                storeInitialValue(e);
            }
        });

        // Apply live preview
        input.addEventListener('input', applyStyle);

        // Create command on finalized change
        input.addEventListener('change', (e) => {
            if (!currentNodeForStyle || styleChangeStartValue === null) return;

            const styleProperty = e.target.dataset.style;
            const finalValue = (e.target.type === 'range' || e.target.type === 'number') ? parseFloat(e.target.value) : e.target.value;

            // Use weak inequality to catch type differences (e.g., "1" vs 1)
            if (styleChangeStartValue != finalValue) {
                // Revert the live preview change before executing the command.
                // The command itself will apply the final style, making it the source of truth.
                currentNodeForStyle.styles[styleProperty] = styleChangeStartValue;
                window.applyStylesToElement(currentNodeForStyle.element, currentNodeForStyle);

                // Create and execute the command
                const command = new window.ChangeNodeStyleCommand(
                    currentNodeForStyle,
                    styleProperty,
                    styleChangeStartValue,
                    finalValue
                );
                window.undoRedoManager.execute(command);
            }
            styleChangeStartValue = null; // Reset for the next interaction
        });
    });
    styleEditor.querySelector('[data-style-section="image-remover"] button').addEventListener('click', () => {
        if (currentNodeForStyle) {
            // This also needs to be an undoable action
            const styleProperty = 'backgroundImage';
            const oldValue = currentNodeForStyle.styles[styleProperty];
            const newValue = null;

            if (oldValue !== newValue) {
                 const command = new window.ChangeNodeStyleCommand(
                    currentNodeForStyle,
                    styleProperty,
                    oldValue,
                    newValue
                );
                window.undoRedoManager.execute(command);
            }
        }
    });

    // API for extensibility: allow registering/removing extra sections
    window.stylePanelSections = window.stylePanelSections || {};
    window.registerStylePanelSection = function(id, htmlOrElement) {
        if (!styleEditor) return null;
        const container = styleEditor.querySelector('[data-section-container]');
        if (!container) return null;
        let el;
        if (typeof htmlOrElement === 'string') {
            const wrapper = document.createElement('div');
            wrapper.innerHTML = htmlOrElement;
            el = wrapper.firstElementChild;
        } else if (htmlOrElement instanceof HTMLElement) {
            el = htmlOrElement;
        } else return null;
        el.dataset.registeredSectionId = id;
        container.appendChild(el);
        window.stylePanelSections[id] = el;
        return el;
    };

    window.unregisterStylePanelSection = function(id) {
        const el = window.stylePanelSections && window.stylePanelSections[id];
        if (el && el.parentNode) el.parentNode.removeChild(el);
        if (window.stylePanelSections) delete window.stylePanelSections[id];
    };
}

function hideStyleEditor() {
    if (styleEditor) {
        styleEditor.style.display = 'none';
    }
    currentNodeForStyle = null;
}

function applyStyle(e) {
    if (!currentNodeForStyle) return;
    const styleProperty = e.target.dataset.style;
    const value = (e.target.type === 'range' || e.target.type === 'number') ? parseFloat(e.target.value) : e.target.value;
    currentNodeForStyle.styles[styleProperty] = value;
    window.applyStylesToElement(currentNodeForStyle.element, currentNodeForStyle);
    if (styleProperty === 'shape') {
        window.updateConnectionsForNode(currentNodeForStyle.id);
    }
    updateStyleEditorUI();
}

function openStyleEditor() {
    const nodeEl = currentContextMenuTarget;
    if (!nodeEl) return;
    currentNodeForStyle = nodes.find(n => n.id === nodeEl.id);
    if (!currentNodeForStyle) return;
    updateStyleEditorUI();
    // Ensure custom element style editor is hidden when opening node style editor
    try { hideCustomElementStyleEditor(); } catch (e) {}
    // Recalculate layout (ensure panel sits under toolbar) then show
    if (styleEditor && typeof styleEditor.updateLayout === 'function') styleEditor.updateLayout();
    styleEditor.style.display = 'block';
    hideContextMenu();
}

function updateStyleEditorUI() {
    if (!styleEditor || !currentNodeForStyle) return;
    const styles = currentNodeForStyle.styles;
    styleEditor.querySelector('[data-style="backgroundColor"]').value = styles.backgroundColor;
    styleEditor.querySelector('[data-style="borderColor"]').value = styles.borderColor;
    styleEditor.querySelector('[data-style="borderWidth"]').value = styles.borderWidth;
    styleEditor.querySelector('[data-style="borderStyle"]').value = styles.borderStyle || 'solid';
    styleEditor.querySelector('[data-style="borderRadius"]').value = styles.borderRadius || 0;
    styleEditor.querySelector('[data-style="shape"]').value = styles.shape || 'rectangle';
    styleEditor.querySelector('[data-style="backgroundType"]').value = styles.backgroundType || 'image';
    styleEditor.querySelector('[data-style-section="image-remover"]').style.display = styles.backgroundImage ? 'block' : 'none';
}

// --- Edytor Stylów Połączenia ---
function createConnectionStyleEditor() {
    connectionStyleEditor = document.createElement('div');
    connectionStyleEditor.className = 'style-editor';
    connectionStyleEditor.id = 'connection-style-editor';
    connectionStyleEditor.innerHTML = `
        <div class="style-editor-header"><span>Styl połączenia</span><span class="style-editor-close">&times;</span></div>
        <div class="style-editor-content">
         <div class="control-category">
                <div class="control-category-title">Tekst</div>
                <div class="custom-style-editor-row custom-style-editor-row-full-width"><label>Kolor:</label><input type="color" data-style="fontColor"></div>
                <div class="custom-style-editor-row custom-style-editor-row-full-width"><label>Rozmiar:</label><input type="number" min="8" max="48" step="1" data-style="fontSize"></div>
                <div class="custom-style-editor-row custom-style-editor-row-full-width">
                    <div class="context-menu-btn-group">
                        <button class="toggle-btn" data-style="fontWeight" title="Pogrubienie"><b>B</b></button>
                        <button class="toggle-btn" data-style="fontStyle" title="Kursywa"><i class="fa-solid fa-italic"></i></button>
                        <button class="toggle-btn" data-style="textDecoration" title="Podkreślenie"><i class="fa-solid fa-underline"></i></button>
                    </div>
                </div>
            </div>
            <div class="control-category">
                <div class="control-category-title">Linia</div>
                <div class="custom-style-editor-row custom-style-editor-row-full-width"><label>Kolor:</label><input type="color" data-style="color"></div>
                <div class="custom-style-editor-row custom-style-editor-row-full-width"><label>Grubość:</label><input type="number" min="1" max="15" step="1" data-style="strokeWidth"></div>
                <div class="custom-style-editor-row custom-style-editor-row-full-width">
                    <label>Warstwa (z-index):</label>
                    <input type="number" data-style="zIndex" min="0" step="1">
                </div>
            </div>
            <div class="control-category">
                <div class="control-category-title">Strzałki</div>
                <div class="custom-style-editor-row custom-style-editor-row-full-width"><label>Wielkość:</label><input type="number" min="4" max="40" step="1" data-style="arrowSize"></div>
                <div class="custom-style-editor-row custom-style-editor-row-full-width">
                    <div class="context-menu-btn-group">
                        <button title="Brak" data-from="none" data-to="none"><i class="fa-solid fa-minus"></i></button>
                        <button title="Koniec" data-from="none" data-to="arrow"><i class="fa-solid fa-arrow-right"></i></button>
                        <button title="Początek" data-from="arrow" data-to="none"><i class="fa-solid fa-arrow-left"></i></button>
                        <button title="Obie" data-from="arrow" data-to="arrow"><i class="fa-solid fa-arrows-left-right"></i></button>
                    </div>
                </div>
            </div>
        </div>
    `;
    document.body.appendChild(connectionStyleEditor);
    // Apply pinned layout so it looks like the node style window
    if (typeof window.applyPinnedPanelLayout === 'function') window.applyPinnedPanelLayout(connectionStyleEditor);
    const header = connectionStyleEditor.querySelector('.style-editor-header');
    header.style.cursor = 'default';
    connectionStyleEditor.querySelector('.style-editor-close').onclick = () => {
        connectionStyleEditor.style.display = 'none';
        currentConnectionForStyle = null;
    };
    connectionStyleEditor.querySelectorAll('input').forEach(input => input.addEventListener('input', applyConnectionStyleChange));
    // Handle arrow button clicks separately from bold button
    const arrowButtons = connectionStyleEditor.querySelectorAll('.context-menu-btn-group button[data-from][data-to]');
    arrowButtons.forEach(btn => {
        btn.addEventListener('click', (e) => {
            if (!currentConnectionForStyle) return;
            const button = e.currentTarget;
            currentConnectionForStyle.styles.arrowStart = button.dataset.from;
            currentConnectionForStyle.styles.arrowEnd = button.dataset.to;
            applyConnectionStyles(currentConnectionForStyle);
            // Only remove active class from arrow buttons, not from bold button
            arrowButtons.forEach(b => b.classList.remove('active'));
            button.classList.add('active');
        });
    });

    connectionStyleEditor.querySelector('.toggle-btn[data-style="fontWeight"]').addEventListener('click', (e) => {
        if (!currentConnectionForStyle) return;
        const button = e.currentTarget;
        const newWeight = currentConnectionForStyle.styles.fontWeight === 'bold' ? 'normal' : 'bold';
        currentConnectionForStyle.styles.fontWeight = newWeight;
        button.classList.toggle('active', newWeight === 'bold');
        applyConnectionLabelStyles(currentConnectionForStyle);
    });

    connectionStyleEditor.querySelector('.toggle-btn[data-style="fontStyle"]').addEventListener('click', (e) => {
        if (!currentConnectionForStyle) return;
        const button = e.currentTarget;
        const newStyle = currentConnectionForStyle.styles.fontStyle === 'italic' ? 'normal' : 'italic';
        currentConnectionForStyle.styles.fontStyle = newStyle;
        button.classList.toggle('active', newStyle === 'italic');
        applyConnectionLabelStyles(currentConnectionForStyle);
    });

    connectionStyleEditor.querySelector('.toggle-btn[data-style="textDecoration"]').addEventListener('click', (e) => {
        if (!currentConnectionForStyle) return;
        const button = e.currentTarget;
        const newDecoration = currentConnectionForStyle.styles.textDecoration === 'underline' ? 'none' : 'underline';
        currentConnectionForStyle.styles.textDecoration = newDecoration;
        button.classList.toggle('active', newDecoration === 'underline');
        applyConnectionLabelStyles(currentConnectionForStyle);
    });
}

function applyConnectionStyleChange(e) {
    if (!currentConnectionForStyle) return;
    const styleProperty = e.target.dataset.style;
    const value = e.target.value;
    currentConnectionForStyle.styles[styleProperty] = value;
    
    if (['color', 'strokeWidth', 'arrowSize'].includes(styleProperty)) {
        applyConnectionStyles(currentConnectionForStyle);
    } else if (['fontColor', 'fontSize'].includes(styleProperty)) {
        applyConnectionLabelStyles(currentConnectionForStyle);
    } else if (styleProperty === 'zIndex' && currentConnectionForStyle.lineGroup) {
        const newZIndex = parseInt(value, 10);
        if (!isNaN(newZIndex)) {
            currentConnectionForStyle.lineGroup.style.zIndex = newZIndex;
            const groups = Array.from(window.connectionsContainer.children);
            groups.sort((a, b) => {
                const zIndexA = parseInt(a.style.zIndex) || 0;
                const zIndexB = parseInt(b.style.zIndex) || 0;
                return zIndexA - zIndexB;
            });
            groups.forEach(g => window.connectionsContainer.appendChild(g));
        }
    }
}

function openConnectionStyleEditor() {
    const handleEl = currentContextMenuTarget;
    if (!handleEl) return;
    currentConnectionForStyle = connections.find(c => c.handle === handleEl);
    if (!currentConnectionForStyle) return;
    const styles = currentConnectionForStyle.styles;
    connectionStyleEditor.querySelector('[data-style="color"]').value = styles.color;
    connectionStyleEditor.querySelector('[data-style="strokeWidth"]').value = styles.strokeWidth || 2;
    connectionStyleEditor.querySelector('[data-style="arrowSize"]').value = styles.arrowSize || 6;
    connectionStyleEditor.querySelector('[data-style="zIndex"]').value = styles.zIndex || 5;
    const arrowBtns = connectionStyleEditor.querySelectorAll('.context-menu-btn-group button[data-from][data-to]');
    arrowBtns.forEach(btn => {
        btn.classList.remove('active');
        if (btn.dataset.from === styles.arrowStart && btn.dataset.to === styles.arrowEnd) {
            btn.classList.add('active');
        }
    });
    connectionStyleEditor.querySelector('[data-style="fontColor"]').value = styles.fontColor || '#333333';
    connectionStyleEditor.querySelector('[data-style="fontSize"]').value = styles.fontSize || 14;
    
    // Set active state for text style buttons
    connectionStyleEditor.querySelector('.toggle-btn[data-style="fontWeight"]').classList.toggle('active', styles.fontWeight === 'bold');
    connectionStyleEditor.querySelector('.toggle-btn[data-style="fontStyle"]').classList.toggle('active', styles.fontStyle === 'italic');
    connectionStyleEditor.querySelector('.toggle-btn[data-style="textDecoration"]').classList.toggle('active', styles.textDecoration === 'underline');
    
    if (typeof window.applyPinnedPanelLayout === 'function') window.applyPinnedPanelLayout(connectionStyleEditor);
    connectionStyleEditor.style.display = 'block';
    hideContextMenu();
}



// --- Logika Tooltipa dla tytułu węzła ---
function showTitleTooltip(e) {
    const textEl = e.currentTarget;
    const nodeEl = textEl.closest('.node');
    if (!nodeEl) return;

    // Pokaż tooltip tylko, jeśli tekst faktycznie się nie mieści
    if (textEl.scrollWidth > textEl.clientWidth) {
        const nodeData = nodes.find(n => n.id === nodeEl.id);
        if (!nodeData) return;

        // Stwórz element tooltipa, jeśli jeszcze nie istnieje
        if (!titleTooltip) {
            titleTooltip = document.createElement('div');
            titleTooltip.className = 'node-title-tooltip';
            document.body.appendChild(titleTooltip);
        }

        titleTooltip.textContent = nodeData.text;
        titleTooltip.style.display = 'block';
        // Pozycjonuj tooltip blisko kursora
        titleTooltip.style.left = `${e.clientX + 15}px`;
        titleTooltip.style.top = `${e.clientY + 15}px`;
    }
}

function hideTitleTooltip() {
    if (titleTooltip) {
        titleTooltip.style.display = 'none';
    }
}

// --- Zarządzanie edytorem notatek (nowa logika dla wielu okien) ---
function onNoteIconClick(e) {
    e.stopPropagation(); // Zapobiegaj uruchomieniu przeciągania węzła
    currentContextMenuTarget = e.target.closest('.node');
    openNoteEditorForNode(currentContextMenuTarget);
}

function showCustomPrompt(question, defaultValue = '') {
    return new Promise((resolve) => {
        const overlay = document.getElementById('custom-prompt-overlay');
        const promptEl = document.getElementById('custom-prompt');
        const questionEl = document.getElementById('prompt-question');
        const inputEl = document.getElementById('prompt-input');
        const okBtn = document.getElementById('prompt-ok-btn');
        const cancelBtn = document.getElementById('prompt-cancel-btn');

        questionEl.textContent = question;
        inputEl.value = defaultValue;
        overlay.classList.remove('hidden');
        inputEl.focus();
        inputEl.select();

        const closePrompt = (value) => {
            overlay.classList.add('hidden');
            okBtn.onclick = null;
            cancelBtn.onclick = null;
            inputEl.onkeydown = null;
            resolve(value);
        };

        okBtn.onclick = () => closePrompt(inputEl.value);
        cancelBtn.onclick = () => closePrompt(null);
        inputEl.onkeydown = (e) => {
            if (e.key === 'Enter') {
                closePrompt(inputEl.value);
            } else if (e.key === 'Escape') {
                closePrompt(null);
            }
        };
    });
}

function deleteNode() {
    if (!currentContextMenuTarget) return;
    deleteNodeByElement(currentContextMenuTarget);
    hideContextMenu();
}

function deleteNodeByElement(nodeToRemove) {
    if (!nodeToRemove) return;
    
    // Create and execute delete command
    if (window.undoRedoManager) {
        const deleteCommand = new DeleteNodeCommand(nodeToRemove, nodes, connections, selectedNodes);
        window.undoRedoManager.execute(deleteCommand);
    } else {
        console.warn('UndoRedoManager not initialized, proceeding with direct deletion');
        // Fall back to direct deletion if undo/redo system is not available
        deleteNodeDirect(nodeToRemove);
    }
}

// Direct deletion function (moved from original deleteNodeByElement)
function deleteNodeDirect(nodeToRemove) {
    if (!nodeToRemove) return;
    const nodeId = nodeToRemove.id;

    // 1. Usuń wszystkie połączenia powiązane z tym węzłem
    const connectionsToRemove = connections.filter(conn => conn.from === nodeId || conn.to === nodeId);
    connectionsToRemove.forEach(conn => {
        conn.line.remove();
        if (conn.handle) conn.handle.remove();
        if (conn.labelElement) conn.labelElement.remove();
    });
    // Zaktualizuj główną tablicę połączeń
    connections = connections.filter(conn => conn.from !== nodeId && conn.to !== nodeId);

    // 2. Usuń węzeł z tablicy węzłów
    const nodeIndex = nodes.findIndex(node => node.id === nodeId);
    if (nodeIndex > -1) {
        nodes.splice(nodeIndex, 1);
    }

    // 3. Usuń element DOM
    if (nodeToRemove.parentNode) {
        nodeToRemove.parentNode.removeChild(nodeToRemove);
    }

    // 4. Usuń z zaznaczenia
    if (selectedNodes.has(nodeId)) {
        selectedNodes.delete(nodeId);
        window.updateAlignmentButtonsVisibility();
    }

    // Jeśli edytor stylów lub notatek był otwarty dla tego węzła, zamknij go
    if (currentNodeForStyle && currentNodeForStyle.id === nodeId) {
        styleEditor.style.display = 'none';
        // Jeśli węzeł był w trybie edycji, ukryj pasek narzędzi
        if (currentNodeForStyle.element.classList.contains('layout-editing')) {
            hideLayoutToolbar();
        }
        currentNodeForStyle = null;
    }
    // Jeśli edytor notatek był otwarty dla tego węzła, zamknij go
    if (openNoteEditors[nodeId]) {
        openNoteEditors[nodeId].remove();
        delete openNoteEditors[nodeId];
    }

    // 3. Usuń element węzła z DOM
    nodeToRemove.remove();
}

// --- Inicjalizacja UI ---
document.addEventListener('DOMContentLoaded', () => {
    createContextMenu();
    createStyleEditor();
    createConnectionStyleEditor();
    createCustomElementStyleEditor();
});
