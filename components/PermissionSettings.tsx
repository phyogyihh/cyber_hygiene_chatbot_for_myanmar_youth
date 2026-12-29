// components/PermissionSettings.tsx - COMPLETE VERSION
import React, { useState, useEffect } from 'react';

interface PermissionSettingsProps {
  isOpen: boolean;
  onClose: () => void;
  language: 'en' | 'my';
  currentPermissions: string[];
  onSavePermissions: (permissions: string[]) => void;
}

export const PermissionSettings: React.FC<PermissionSettingsProps> = ({
  isOpen,
  onClose,
  language,
  currentPermissions,
  onSavePermissions,
}) => {
  const [tempPermissions, setTempPermissions] = useState<string[]>(currentPermissions);

  const permissionOptions = [
    {
      id: 'edit_chats',
      label_en: 'Edit Chats',
      label_my: 'စကားပြောပြင်ဆင်ခွင့်',
      description_en: 'Rename and modify chat sessions',
      description_my: 'စကားပြောများ အမည်ပြောင်းခြင်း၊ ပြုပြင်ခြင်း',
      icon: 'edit',
    },
    {
      id: 'delete_chats',
      label_en: 'Delete Chats',
      label_my: 'စကားပြောဖျက်ခွင့်',
      description_en: 'Permanently delete chat sessions',
      description_my: 'စကားပြောများ လုံးဝဖျက်ခြင်း',
      icon: 'delete',
    },
    {
      id: 'search_chats',
      label_en: 'Search Chats',
      label_my: 'စကားပြောရှာဖွေခွင့်',
      description_en: 'Search through chat history',
      description_my: 'စကားပြောမှတ်တမ်းများ ရှာဖွေခြင်း',
      icon: 'search',
    },
    {
      id: 'manage_sessions',
      label_en: 'Manage Sessions',
      label_my: 'စကားပြောစီမံခွင့်',
      description_en: 'Create and organize chat sessions',
      description_my: 'စကားပြောများ ဖန်တီးခြင်း၊ စီစဉ်ခြင်း',
      icon: 'folder',
    },
  ];

  useEffect(() => {
    if (isOpen) {
      setTempPermissions(currentPermissions);
    }
  }, [isOpen, currentPermissions]);

  const handleToggle = (permissionId: string) => {
    setTempPermissions(prev =>
      prev.includes(permissionId)
        ? prev.filter(id => id !== permissionId)
        : [...prev, permissionId]
    );
  };

  const handleSelectAll = () => {
    setTempPermissions(permissionOptions.map(opt => opt.id));
  };

  const handleDeselectAll = () => {
    setTempPermissions([]);
  };

  const handleReset = () => {
    setTempPermissions(['edit_chats', 'delete_chats', 'search_chats']);
  };

  const handleSave = () => {
    onSavePermissions(tempPermissions);
    onClose();
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black/50 dark:bg-black/70 backdrop-blur-sm z-[100] flex items-center justify-center p-4">
      <div className="bg-white dark:bg-cyber-900 rounded-2xl shadow-2xl w-full max-w-md max-h-[90vh] overflow-hidden border border-slate-200 dark:border-cyber-700">
        {/* Header */}
        <div className="p-6 border-b border-slate-100 dark:border-cyber-700">
          <div className="flex items-center gap-3 mb-2">
            <div className="h-10 w-10 rounded-full bg-gradient-to-br from-cyber-500 to-purple-500 flex items-center justify-center">
              <span className="material-icons text-white">admin_panel_settings</span>
            </div>
            <div>
              <h2 className="text-xl font-bold text-slate-900 dark:text-white">
                {language === 'my' ? 'ခွင့်ပြုချက်စီမံခန့်ခွဲမှု' : 'Permission Settings'}
              </h2>
              <p className="text-sm text-slate-500 dark:text-slate-400">
                {language === 'my' 
                  ? 'သင်၏စကားပြောများ စီမံခွင့်များကို ပြောင်းလဲပါ'
                  : 'Manage your chat session permissions'
                }
              </p>
            </div>
          </div>
        </div>

        {/* Permissions List */}
        <div className="p-6 overflow-y-auto max-h-[50vh]">
          <div className="flex justify-between items-center mb-4">
            <h3 className="font-medium text-slate-700 dark:text-slate-300">
              {language === 'my' ? 'ခွင့်ပြုချက်များ' : 'Permissions'}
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
            {permissionOptions.map(permission => {
              const isSelected = tempPermissions.includes(permission.id);
              return (
                <div
                  key={permission.id}
                  className={`p-4 rounded-xl border transition-all ${
                    isSelected
                      ? 'border-cyber-500 bg-cyber-50 dark:bg-cyber-800/30'
                      : 'border-slate-200 dark:border-cyber-700 bg-slate-50 dark:bg-cyber-800'
                  }`}
                  onClick={() => handleToggle(permission.id)}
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
                      <div className="flex items-center justify-between">
                        <h4 className="font-medium text-slate-900 dark:text-white">
                          {language === 'my' ? permission.label_my : permission.label_en}
                        </h4>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleToggle(permission.id);
                          }}
                          className={`h-5 w-10 rounded-full transition-colors ${
                            isSelected
                              ? 'bg-cyber-500'
                              : 'bg-slate-300 dark:bg-cyber-700'
                          }`}
                        >
                          <div className={`h-4 w-4 rounded-full bg-white transform transition-transform ${
                            isSelected
                              ? 'translate-x-5'
                              : 'translate-x-1'
                          }`} />
                        </button>
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                        {language === 'my' ? permission.description_my : permission.description_en}
                      </p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="mt-6 p-4 bg-slate-50 dark:bg-cyber-800 rounded-xl">
            <div className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-400">
              <span className="material-icons text-cyber-500">info</span>
              <p className="text-xs">
                {language === 'my'
                  ? 'ခွင့်ပြုချက်များကို ပြောင်းလဲပါက စာမျက်နှာ ပြန်လည်စတင်ရန် လိုအပ်နိုင်ပါသည်။'
                  : 'You may need to refresh the page for permission changes to take effect.'
                }
              </p>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="p-6 border-t border-slate-100 dark:border-cyber-700 flex gap-3">
          <button
            onClick={handleReset}
            className="px-4 py-2 border border-slate-300 dark:border-cyber-700 rounded-lg text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-cyber-800 transition-colors text-sm"
          >
            {language === 'my' ? 'ပုံသေသတ်မှတ်ချက်' : 'Reset Default'}
          </button>
          <button
            onClick={onClose}
            className="px-4 py-2 border border-slate-300 dark:border-cyber-700 rounded-lg text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-cyber-800 transition-colors text-sm flex-1"
          >
            {language === 'my' ? 'မလုပ်တော့ပါ' : 'Cancel'}
          </button>
          <button
            onClick={handleSave}
            className="px-4 py-2 bg-cyber-500 text-white rounded-lg hover:bg-cyber-600 transition-colors text-sm flex-1"
          >
            {language === 'my' ? 'သိမ်းဆည်းမည်' : 'Save Changes'}
          </button>
        </div>
      </div>
    </div>
  );
};