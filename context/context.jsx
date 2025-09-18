"use client";

import React, { createContext, useContext, useState } from "react";

export const CanvasContext = createContext();

export const useCanvas = () => {
    const context = useContext(CanvasContext);

    if (!context) {
        throw new Error("useCanvas must be used within a CanvasProvider");
    }
    return context;
};

// Add this Provider component
export function CanvasProvider({ children }) {
    const [activeTool, setActiveTool] = useState('resize');
    const [canvasEditor, setCanvasEditor] = useState(null);

    const onToolChange = (toolId) => {
        setActiveTool(toolId);
    };

    const value = {
        activeTool,
        canvasEditor,
        setCanvasEditor,
        onToolChange,
    };

    return (
        <CanvasContext.Provider value={value}>
            {children}
        </CanvasContext.Provider>
    );
}