# Text Field Style Editor Documentation

## Overview

The Text Field Style Editor is a unified styling window that handles all text field elements in the MaindMap application, regardless of where they are placed. Whether a text field is dragged onto the canvas or onto an existing node, the same style editor window is used.

## Window Name

The styling window for text fields is consistently named **"Text Field Style Editor"** throughout the application.

## When It Opens

The Text Field Style Editor opens when:
1. A user right-clicks on any text field element (whether placed on the canvas or on a node)
2. Selects "Style" or "Edit Style" from the context menu

## Contents of the Style Editor

The Text Field Style Editor contains the following sections and options:

### 1. Text Formatting Toolbar
- **Bold** (pogrubienie) - Toggles bold text formatting
- **Italic** (kursywa) - Toggles italic text formatting
- **Underline** (podkreślenie) - Toggles underlined text
- **Text Alignment** - Aligns text to left, center, or right

### 2. Style Options
- **Text Color** (`color`) - Sets the color of the text
- **Font Size** (`fontSize`) - Adjusts the size of the text (8px-72px)
- **Background Color** (`backgroundColor`) - Sets the background color of the text field
- **Background Opacity** (`backgroundOpacity`) - Controls the transparency of the background (0-1)
- **Border Color** (`borderColor`) - Sets the color of the element's border
- **Border Width** (`borderWidth`) - Adjusts the thickness of the border (0-15px)
- **Border Style** (`borderStyle`) - Chooses between solid, dashed, or dotted borders
- **Element Width** - Sets the width of the text field element
- **Element Height** - Sets the height of the text field element
- **Relative/Absolute Size Toggle** - Switches between relative sizing (percentage-based) and absolute sizing (pixel-based)

## Default Styles

When a text field is first created, it has the following default styles:
- Text color: `#000000` (black)
- Font size: 14px
- Background color: `#ffffff` (white)
- Background opacity: 1 (fully opaque)
- Border color: `#cccccc` (light gray)
- Border width: 1px
- Border style: solid
- Text alignment: left
- Font weight: normal
- Font style: normal
- Text decoration: none

## Consistency Across Placement

The Text Field Style Editor provides a consistent experience regardless of where the text field is placed:
- Text fields dragged onto the canvas
- Text fields dragged onto existing nodes

This unified approach ensures that users have the same styling options and interface no matter how they choose to organize their mind map.
