// Initialize global UndoRedoManager
window.undoRedoManager = new UndoRedoManager();

// Add keyboard event listeners for undo/redo
document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey) {
        if (e.key === 'z' || e.key === 'Z') {
            e.preventDefault();
            if (e.shiftKey) {
                // Ctrl+Shift+Z or Cmd+Shift+Z - Redo
                // Alt modifier for multiple steps
                const steps = e.altKey ? 5 : 1;
                // Prefer a selected node in layout-editing, then last selected, then any layout-editing node
                let editingNode = document.querySelector('.node.layout-editing.selected');
                if (!editingNode) {
                    if (window.selectedNodes && window.selectedNodes.size) {
                        const ids = Array.from(window.selectedNodes);
                        const lastId = ids[ids.length - 1];
                        const el = document.getElementById(lastId);
                        if (el && el.classList.contains('layout-editing')) editingNode = el;
                    }
                }
                if (!editingNode) editingNode = document.querySelector('.node.layout-editing');
                if (editingNode) {
                    window.nodeRedo(editingNode.id, steps);
                } else {
                    window.undoRedoManager.redo(steps);
                }
            } else {
                // Ctrl+Z or Cmd+Z - Undo
                // Alt modifier for multiple steps
                const steps = e.altKey ? 5 : 1;
                // Prefer a selected node in layout-editing, then last selected, then any layout-editing node
                let editingNode = document.querySelector('.node.layout-editing.selected');
                if (!editingNode) {
                    if (window.selectedNodes && window.selectedNodes.size) {
                        const ids = Array.from(window.selectedNodes);
                        const lastId = ids[ids.length - 1];
                        const el = document.getElementById(lastId);
                        if (el && el.classList.contains('layout-editing')) editingNode = el;
                    }
                }
                if (!editingNode) editingNode = document.querySelector('.node.layout-editing');
                if (editingNode) {
                    window.nodeUndo(editingNode.id, steps);
                } else {
                    window.undoRedoManager.undo(steps);
                }
            }
        } else if ((e.key === 'y' || e.key === 'Y') && !e.shiftKey) {
            // Ctrl+Y or Cmd+Y - Alternative Redo
            e.preventDefault();
            // Alt modifier for multiple steps
            const steps = e.altKey ? 5 : 1;
            // Prefer a selected node in layout-editing, then last selected, then any layout-editing node
            let editingNode = document.querySelector('.node.layout-editing.selected');
            if (!editingNode) {
                if (window.selectedNodes && window.selectedNodes.size) {
                    const ids = Array.from(window.selectedNodes);
                    const lastId = ids[ids.length - 1];
                    const el = document.getElementById(lastId);
                    if (el && el.classList.contains('layout-editing')) editingNode = el;
                }
            }
            if (!editingNode) editingNode = document.querySelector('.node.layout-editing');
            if (editingNode) {
                window.nodeRedo(editingNode.id, steps);
            } else {
                window.undoRedoManager.redo(steps);
            }
        }
    }
});