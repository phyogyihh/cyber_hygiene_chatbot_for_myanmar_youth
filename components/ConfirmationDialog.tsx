// components/ConfirmationDialog.tsx
import React from 'react';

interface ConfirmationDialogProps {
  isOpen: boolean;
  title: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  confirmColor?: 'red' | 'blue' | 'green' | 'yellow';
  onConfirm: () => void;
  onCancel: () => void;
}

export const ConfirmationDialog: React.FC<ConfirmationDialogProps> = ({
  isOpen,
  title,
  message,
  confirmText = 'Confirm',
  cancelText = 'Cancel',
  confirmColor = 'red',
  onConfirm,
  onCancel,
}) => {
  if (!isOpen) return null;

  const getConfirmButtonClass = () => {
    switch (confirmColor) {
      case 'red':
        return 'bg-red-500 hover:bg-red-600 focus:ring-red-300';
      case 'blue':
        return 'bg-blue-500 hover:bg-blue-600 focus:ring-blue-300';
      case 'green':
        return 'bg-green-500 hover:bg-green-600 focus:ring-green-300';
      case 'yellow':
        return 'bg-yellow-500 hover:bg-yellow-600 focus:ring-yellow-300';
      default:
        return 'bg-red-500 hover:bg-red-600 focus:ring-red-300';
    }
  };

  return (
    <div className="fixed inset-0 bg-black/50 dark:bg-black/70 backdrop-blur-sm z-[60] flex items-center justify-center p-4">
      <div className="bg-white dark:bg-cyber-900 rounded-2xl shadow-2xl w-full max-w-md overflow-hidden border border-slate-200 dark:border-cyber-700">
        <div className="p-6">
          <div className="flex items-center gap-4 mb-4">
            <div className={`h-12 w-12 rounded-full flex items-center justify-center ${
              confirmColor === 'red' ? 'bg-red-100 text-red-600 dark:bg-red-900/30 dark:text-red-400' :
              confirmColor === 'blue' ? 'bg-blue-100 text-blue-600 dark:bg-blue-900/30 dark:text-blue-400' :
              confirmColor === 'green' ? 'bg-green-100 text-green-600 dark:bg-green-900/30 dark:text-green-400' :
              'bg-yellow-100 text-yellow-600 dark:bg-yellow-900/30 dark:text-yellow-400'
            }`}>
              <span className="material-icons text-2xl">
                {confirmColor === 'red' ? 'delete' :
                 confirmColor === 'blue' ? 'info' :
                 confirmColor === 'green' ? 'check_circle' : 'warning'}
              </span>
            </div>
            <div className="flex-1">
              <h2 className="text-xl font-bold text-slate-900 dark:text-white">{title}</h2>
              <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">{message}</p>
            </div>
          </div>
        </div>
        
        <div className="p-6 border-t border-slate-100 dark:border-cyber-700 flex gap-3">
          <button
            onClick={onCancel}
            className="flex-1 py-3 px-4 rounded-xl border border-slate-300 dark:border-cyber-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-cyber-800 transition-colors font-medium focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-slate-500"
            type="button"
          >
            {cancelText}
          </button>
          <button
            onClick={onConfirm}
            className={`flex-1 py-3 px-4 rounded-xl text-white font-medium transition-colors focus:outline-none focus:ring-2 focus:ring-offset-2 ${getConfirmButtonClass()}`}
            type="button"
          >
            {confirmText}
          </button>
        </div>
      </div>
    </div>
  );
};