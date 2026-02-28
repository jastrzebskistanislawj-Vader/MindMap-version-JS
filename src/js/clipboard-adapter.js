/**
 * Clipboard Adapter for MaindMap
 * Bridges the new global clipboard system with existing clipboard variables
 */

// Ensure globalClipboard is available
if (typeof window.globalClipboard === 'undefined') {
    console.warn('Global clipboard system not found. Please include clipboard-system.js before this file.');
}

/**
 * Adapter functions to integrate new clipboard system with existing code
 */
const ClipboardAdapter = {
    /**
     * Sync the new clipboard system with existing clipboard variables
     */
    syncWithExistingVariables() {
        // Only sync if global clipboard is available
        if (typeof window.globalClipboard !== 'undefined') {
            // Handle clonedNode
            if (window.globalClipboard.hasType(window.globalClipboard.getTypes().NODE)) {
                const clipboardData = window.globalClipboard.peek();
                if (clipboardData && clipboardData.elements.length > 0) {
                    window.clonedNode = clipboardData.elements[0];
                }
            } else {
                window.clonedNode = null;
            }
            
            // Handle copiedStyle
            if (window.globalClipboard.hasType(window.globalClipboard.getTypes().STYLE)) {
                const clipboardData = window.globalClipboard.peek();
                if (clipboardData) {
                    window.copiedStyle = {
                        sourceId: clipboardData.source || null,
                        type: clipboardData.elements[0]?.styleType || 'node',
                        data: clipboardData.elements[0]
                    };
                }
            } else {
                window.copiedStyle = null;
            }
            
            // Handle copiedSize
            if (window.globalClipboard.hasType(window.globalClipboard.getTypes().SIZE)) {
                const clipboardData = window.globalClipboard.peek();
                if (clipboardData) {
                    window.copiedSize = {
                        sourceId: clipboardData.source || null,
                        data: clipboardData.elements[0]
                    };
                }
            } else {
                window.copiedSize = null;
            }
            
            // Handle copiedLayout
            if (window.globalClipboard.hasType(window.globalClipboard.getTypes().LAYOUT)) {
                const clipboardData = window.globalClipboard.peek();
                if (clipboardData) {
                    window.copiedLayout = {
                        sourceId: clipboardData.source || null,
                        data: clipboardData.elements[0]
                    };
                }
            } else {
                window.copiedLayout = null;
            }
            
            // Handle copiedContent
            if (window.globalClipboard.hasType(window.globalClipboard.getTypes().CONTENT)) {
                const clipboardData = window.globalClipboard.peek();
                if (clipboardData) {
                    window.copiedContent = {
                        sourceId: clipboardData.source || null,
                        data: clipboardData.elements[0]
                    };
                }
            } else {
                window.copiedContent = null;
            }
        }
    },
    
    /**
     * Update the new clipboard system based on existing clipboard variables
     */
    updateFromExistingVariables() {
        // Only update if global clipboard is available
        if (typeof window.globalClipboard !== 'undefined') {
            // Handle clonedNode
            if (window.clonedNode !== null) {
                window.globalClipboard.copy(window.clonedNode, window.globalClipboard.getTypes().NODE, 'clonedNode');
            }
            
            // Handle copiedStyle
            if (window.copiedStyle !== null) {
                window.globalClipboard.copy(window.copiedStyle.data, window.globalClipboard.getTypes().STYLE, window.copiedStyle.sourceId);
            }
            
            // Handle copiedSize
            if (window.copiedSize !== null) {
                window.globalClipboard.copy(window.copiedSize.data, window.globalClipboard.getTypes().SIZE, window.copiedSize.sourceId);
            }
            
            // Handle copiedLayout
            if (window.copiedLayout !== null) {
                window.globalClipboard.copy(window.copiedLayout.data, window.globalClipboard.getTypes().LAYOUT, window.copiedLayout.sourceId);
            }
            
            // Handle copiedContent
            if (window.copiedContent !== null) {
                window.globalClipboard.copy(window.copiedContent.data, window.globalClipboard.getTypes().CONTENT, window.copiedContent.sourceId);
            }
        }
    },
    
    /**
     * Enhanced clear function that clears both systems
     */
    clearAll() {
        // Clear existing variables
        window.clonedNode = null;
        window.copiedStyle = null;
        window.copiedSize = null;
        window.copiedLayout = null;
        window.copiedContent = null;
        
        // Clear new system if available
        if (typeof window.globalClipboard !== 'undefined') {
            window.globalClipboard.clear();
        }
        
        // Update UI elements
        if (typeof window.toggleCopyModeBtn !== 'undefined') {
            window.toggleCopyModeBtn.classList.remove('has-style');
        }
        if (typeof window.copyStyleBtn !== 'undefined') {
            window.copyStyleBtn.classList.remove('has-style');
        }
        if (typeof window.copySizeBtn !== 'undefined') {
            window.copySizeBtn.classList.remove('has-style');
        }
        if (typeof window.copyLayoutBtn !== 'undefined') {
            window.copyLayoutBtn.classList.remove('has-style');
        }
        if (typeof window.copyContentBtn !== 'undefined') {
            window.copyContentBtn.classList.remove('has-style');
        }
    }
};

// Make adapter globally accessible
window.ClipboardAdapter = ClipboardAdapter;

// Export for module systems (if needed)
if (typeof module !== 'undefined' && module.exports) {
    module.exports = { ClipboardAdapter };
}
