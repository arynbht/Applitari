import React from 'react';

export default function LoadingOverlay({ message = "Loading..." }) {
  return (
    <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-background/80 backdrop-blur-sm px-4 text-center">
      <div className="w-16 h-16 border-4 border-electricBlue/30 border-t-electricBlue rounded-full animate-spin mb-4" />
      <h2 className="text-xl font-medium text-white">{message}</h2>
    </div>
  );
}
