// hooks/usePermissions.ts - FIXED VERSION
import { useState, useEffect } from 'react';

export const usePermissions = () => {
  const [permissions, setPermissions] = useState<string[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const loadPermissions = () => {
      const savedPermissions = localStorage.getItem('cyberguard_permissions');
      if (savedPermissions) {
        try {
          setPermissions(JSON.parse(savedPermissions));
        } catch (error) {
          console.error('Failed to parse permissions:', error);
          // Default permissions
          setPermissions(['edit_chats', 'delete_chats', 'search_chats']);
        }
      } else {
        // If no permissions saved, use defaults
        setPermissions(['edit_chats', 'delete_chats', 'search_chats']);
      }
      setIsLoading(false);
    };

    loadPermissions();
  }, []);

  const hasPermission = (permissionId: string): boolean => {
    // Check if permission exists in array
    return permissions.includes(permissionId);
  };

  const updatePermissions = (newPermissions: string[]) => {
    setPermissions(newPermissions);
    localStorage.setItem('cyberguard_permissions', JSON.stringify(newPermissions));
  };

  const getPermissions = () => permissions;
  
  const resetToDefault = () => {
    const defaultPerms = ['edit_chats', 'delete_chats', 'search_chats'];
    updatePermissions(defaultPerms);
  };

  return {
    permissions: getPermissions(),
    isLoading,
    hasPermission,
    updatePermissions,
    resetToDefault,
  };
};