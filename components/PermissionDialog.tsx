// components/PermissionDialog.tsx
import React, { useState } from 'react';

interface PermissionDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onAccept: (selectedPermissions: string[]) => void;
  language: 'en' | 'my';
}

export const PermissionDialog: React.FC<PermissionDialogProps> = ({
  isOpen,
  onClose,
  onAccept,
  language,
}) => {
  const [selectedPermissions, setSelectedPermissions] = useState<string[]>([
    'edit_chats',
    'delete_chats',
    'search_chats',
  ]);

  const permissions = [
    {
      id: 'edit_chats',
      icon: 'edit',
      title_en: 'Edit Chats',
      title_my: 'စကားပြောများ ပြင်ဆင်ခွင့်',
      description_en: 'Rename and modify your chat sessions',
      description_my: 'စကားပြောများကို အမည်ပြောင်းခြင်း၊ ပြုပြင်ခြင်း',
    },
    {
      id: 'delete_chats',
      icon: 'delete',
      title_en: 'Delete Chats',
      title_my: 'စကားပြောများ ဖျက်ခွင့်',
      description_en: 'Permanently delete chat sessions',
      description_my: 'စကားပြောများကို လုံးဝဖျက်ခြင်း',
    },
    {
      id: 'search_chats',
      icon: 'search',
      title_en: 'Search Chats',
      title_my: 'စကားပြောများ ရှာဖွေခွင့်',
      description_en: 'Search through your chat history',
      description_my: 'စကားပြောမှတ်တမ်းများအား ရှာဖွေခြင်း',
    },
    {
      id: 'export_chats',
      icon: 'download',
      title_en: 'Export Chats',
      title_my: 'စကားပြောများ ထုတ်ယူခွင့်',
      description_en: 'Export chat conversations as files',
      description_my: 'စကားပြောများကို ဖိုင်အဖြစ် ထုတ်ယူခြင်း',
    },
    {
      id: 'manage_sessions',
      icon: 'folder',
      title_en: 'Manage Sessions',
      title_my: 'စကားပြောများ စီမံခွင့်',
      description_en: 'Create, organize, and manage chat sessions',
      description_my: 'စကားပြောများ ဖန်တီးခြင်း၊ စီစဉ်ခြင်း၊ စီမံခြင်း',
    },
  ];

  const handlePermissionToggle = (permissionId: string) => {
    setSelectedPermissions(prev =>
      prev.includes(permissionId)
        ? prev.filter(id => id !== permissionId)
        : [...prev, permissionId]
    );
  };

  const handleSelectAll = () => {
    setSelectedPermissions(permissions.map(p => p.id));
  };

  const handleDeselectAll = () => {
    setSelectedPermissions([]);
  };

  const handleAccept = () => {
    // Save permissions to localStorage
    localStorage.setItem('cyberguard_permissions', JSON.stringify(selectedPermissions));
    onAccept(selectedPermissions);
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black/50 dark:bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-white dark:bg-cyber-900 rounded-2xl shadow-2xl w-full max-w-lg max-h-[90vh] overflow-hidden">
        {/* Header */}
        <div className="p-6 border-b border-slate-200 dark:border-cyber-700">
          <div className="flex items-center gap-3 mb-2">
            <div className="h-10 w-10 rounded-full bg-gradient-to-br from-red-500 to-cyber-500 flex items-center justify-center">
              <span className="material-icons text-white">security</span>
            </div>
            <div>
              <h2 className="text-xl font-bold text-slate-900 dark:text-white">
                {language === 'my' ? 'ခွင့်ပြုချက်များ' : 'Permissions'}
              </h2>
              <p className="text-sm text-slate-500 dark:text-slate-400">
                {language === 'my' 
                  ? 'CyberGuard အသုံးပြုရန် လိုအပ်သော ခွင့်ပြုချက်များ'
                  : 'Permissions required to use CyberGuard'
                }
              </p>
            </div>
          </div>
        </div>

        {/* Permissions List */}
        <div className="p-6 overflow-y-auto max-h-[50vh]">
          <div className="flex justify-between items-center mb-4">
            <h3 className="font-medium text-slate-700 dark:text-slate-300">
              {language === 'my' ? 'ဆိုက်ဘာဘားခွင့်ပြုချက်များ' : 'Sidebar Permissions'}
            </h3>
            <div className="flex gap-2">
              <button
                onClick={handleSelectAll}
                className="text-xs px-3 py-1 rounded-full bg-slate-100 dark:bg-cyber-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-cyber-700 transition-colors"
              >
                {language === 'my' ? 'အားလုံးရွေး' : 'Select All'}
              </button>
              <button
                onClick={handleDeselectAll}
                className="text-xs px-3 py-1 rounded-full bg-slate-100 dark:bg-cyber-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-cyber-700 transition-colors"
              >
                {language === 'my' ? 'အားလုံးပယ်' : 'Deselect All'}
              </button>
            </div>
          </div>

          <div className="space-y-3">
            {permissions.map(permission => {
              const isSelected = selectedPermissions.includes(permission.id);
              return (
                <div
                  key={permission.id}
                  className={`p-4 rounded-xl border transition-all cursor-pointer ${
                    isSelected
                      ? 'border-cyber-500 bg-cyber-50 dark:bg-cyber-800/30'
                      : 'border-slate-200 dark:border-cyber-700 bg-slate-50 dark:bg-cyber-800 hover:bg-slate-100 dark:hover:bg-cyber-700/50'
                  }`}
                  onClick={() => handlePermissionToggle(permission.id)}
                >
                  <div className="flex items-center gap-3">
                    <div className={`h-10 w-10 rounded-lg flex items-center justify-center ${
                      isSelected
                        ? 'bg-cyber-500 text-white'
                        : 'bg-white dark:bg-cyber-700 text-slate-400'
                    }`}>
                      <span className="material-icons">{permission.icon}</span>
                    </div>
                    <div className="flex-1">
                      <h4 className="font-medium text-slate-900 dark:text-white">
                        {language === 'my' ? permission.title_my : permission.title_en}
                      </h4>
                      <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                        {language === 'my' ? permission.description_my : permission.description_en}
                      </p>
                    </div>
                    <div className={`h-6 w-6 rounded-full border-2 flex items-center justify-center ${
                      isSelected
                        ? 'border-cyber-500 bg-cyber-500'
                        : 'border-slate-300 dark:border-cyber-600'
                    }`}>
                      {isSelected && (
                        <span className="material-icons text-white text-sm">check</span>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="mt-6 p-4 bg-slate-50 dark:bg-cyber-800 rounded-xl">
            <div className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-400">
              <span className="material-icons text-cyber-500">info</span>
              <p>
                {language === 'my'
                  ? 'ဤခွင့်ပြုချက်များသည် သင်၏စကားပြောများကို စီမံခွင့်ပေးပါသည်။ နောက်ပိုင်းတွင် အဆင့်မြှင့်တင်နိုင်ပါသည်။'
                  : 'These permissions allow you to manage your chats. You can update them later in settings.'
                }
              </p>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="p-6 border-t border-slate-200 dark:border-cyber-700 flex gap-3">
          <button
            onClick={onClose}
            className="flex-1 py-3 px-4 rounded-xl border border-slate-300 dark:border-cyber-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-cyber-800 transition-colors font-medium"
          >
            {language === 'my' ? 'နောက်မှ' : 'Later'}
          </button>
          <button
            onClick={handleAccept}
            className="flex-1 py-3 px-4 rounded-xl bg-gradient-to-r from-cyber-500 to-purple-600 text-white font-medium hover:opacity-90 transition-opacity flex items-center justify-center gap-2"
            disabled={selectedPermissions.length === 0}
          >
            <span className="material-icons">check_circle</span>
            {language === 'my' ? 'ခွင့်ပြုပါ' : 'Accept Permissions'}
          </button>
        </div>
      </div>
    </div>
  );
};