// Default styles for custom elements
window.DEFAULT_CUSTOM_TEXT_STYLES = {
    color: '#000000',
    fontSize: 14,
    backgroundColor: '#ffffff',
    backgroundOpacity: 0.8,
    borderColor: '#cccccc',
    borderWidth: 1,
    borderStyle: 'solid',
    fontWeight: 'normal',
    fontStyle: 'normal',
    textDecoration: 'none',
    textAlign: 'left'
};

window.DEFAULT_CUSTOM_IMAGE_STYLES = {
    borderColor: '#cccccc',
    borderWidth: 1,
    borderStyle: 'dashed',
    backgroundOpacity: 1,
    backgroundColor: 'transparent'
};

window.DEFAULT_CUSTOM_BACKGROUND_STYLES = {
    backgroundColor: '#ffffff',
    backgroundOpacity: 1,
    borderColor: '#cccccc',
    borderWidth: 0,
    borderStyle: 'none',
    borderRadius: 0
};

// Default dimensions for custom elements
window.DEFAULT_CUSTOM_ELEMENT_DIMENSIONS = {
    text: {
        width: 150,
        height: 50
    },
    image: {
        width: 146, // 150 - 2*2px (padding) - 2*1px (border)
        height: 116 // 120 - 2*2px (padding) - 2*1px (border)
    }
};

// Default positioning for custom elements (relative to parent)
window.DEFAULT_CUSTOM_ELEMENT_POSITION = {
    relativeX: 0.02, // 3px/150px (padding + border)
    relativeY: 0.025, // 3px/120px (padding + border)
    relativeWidth: 0.96, // 144px/150px (uwzględnia padding i border)
    relativeHeight: 0.95, // 114px/120px (uwzględnia padding i border)
    isRelative: true
};

// Function to create a new custom element data object
window.createCustomElementData = function(type, nodeId, dropX = 0, dropY = 0, parentWidth = 1, parentHeight = 1) {
    const dimensions = window.DEFAULT_CUSTOM_ELEMENT_DIMENSIONS[type];
    const commonData = {
        id: `custom-${nodeId}-${Date.now()}`,
        type: type,
        relativeX: dropX / parentWidth,
        relativeY: dropY / parentHeight,
        relativeWidth: dimensions.width / parentWidth,
        relativeHeight: dimensions.height / parentHeight,
        isRelative: true,
        snapToParent: true  // New property: default to snapping to parent bounds
    };

    if (type === 'text') {
        return {
            ...commonData,
            content: 'Nowy tekst',
            styles: { ...window.DEFAULT_CUSTOM_TEXT_STYLES }
        };
    } else if (type === 'image') {
        return {
            ...commonData,
            src: null,
            styles: { ...window.DEFAULT_CUSTOM_IMAGE_STYLES }
        };
    } else if (type === 'background') {
        return {
            ...commonData,
            src: null,
            styles: { ...window.DEFAULT_CUSTOM_BACKGROUND_STYLES }
        };
    }

    return null;
};
