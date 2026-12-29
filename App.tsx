import React, { useState, useEffect, useRef, useMemo } from 'react';
import { Auth } from './components/Auth';
import { ChatMessage } from './components/ChatMessage';
import { sendMessageToGemini, checkGeminiAvailable } from './services/apiService';
import { sendMessageToOllama, checkOllamaAvailable, generateFallbackBurmeseResponse } from './services/ollamaService';
import { User, Message, ChatSession, MessageType, Attachment, ChatMode, Lesson, LessonQuiz, UserProgress } from './types';
import { PermissionDialog } from './components/PermissionDialog';
import { usePermissions } from './hooks/usePermissions';
import { ConfirmationDialog } from './components/ConfirmationDialog';
import { PermissionSettings } from './components/PermissionSettings';
import LearningDashboard from './components/LearningDashboard';
import { LessonView } from './components/LessonView';
import { LessonQuizView } from './components/LessonQuizView';

const BACKEND_URL =
  (window as any).VITE_BACKEND_URL ||
  import.meta.env.VITE_BACKEND_URL ||
  'http://localhost:5000';

function App() {
  const [user, setUser] = useState<User | null>(null);
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [currentSessionId, setCurrentSessionId] = useState<string | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  
  const [isRecording, setIsRecording] = useState(false); 
  const [isLoading, setIsLoading] = useState(false);
  const [darkMode, setDarkMode] = useState(false);
  const [language, setLanguage] = useState<'en' | 'my'>('en');
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  
  // Learning mode states
  const [viewingLesson, setViewingLesson] = useState<Lesson | null>(null);
  const [viewingQuiz, setViewingQuiz] = useState<LessonQuiz | null>(null);
  const [quizResults, setQuizResults] = useState<any>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [editingSessionId, setEditingSessionId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState('');
  
  const [chatMode, setChatMode] = useState<ChatMode>('normal');
  const [quizSessionId, setQuizSessionId] = useState<string | null>(null);
  const [quizQuestions, setQuizQuestions] = useState<any[]>([]);
  const [quizAnswers, setQuizAnswers] = useState<Array<{questionId: string, selectedIndex: number, isCorrect: boolean}>>([]);
  const [currentQuizIndex, setCurrentQuizIndex] = useState(0);
  const [quizFinished, setQuizFinished] = useState(false);
  const [quizScore, setQuizScore] = useState<{score: number, total: number} | null>(null);
  const [quizFeedback, setQuizFeedback] = useState<string>('');
  const TOTAL_QUIZ_QUESTIONS = 5;

  // Learning states
  const [lessons, setLessons] = useState<Lesson[]>([]);
  const [userProgress, setUserProgress] = useState<UserProgress | null>(null);
  const [selectedLesson, setSelectedLesson] = useState<Lesson | null>(null);
  const [lessonQuiz, setLessonQuiz] = useState<LessonQuiz | null>(null);
  const [showLearningDashboard, setShowLearningDashboard] = useState(false);
  
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  
  const [isQuizAnswered, setIsQuizAnswered] = useState<boolean>(false);
  const [showPermissionDialog, setShowPermissionDialog] = useState(false);
  const [showPermissionSettings, setShowPermissionSettings] = useState(false);
  const { hasPermission, permissions } = usePermissions();
  
  const [showConfirmDialog, setShowConfirmDialog] = useState(false);
  const [confirmDialogConfig, setConfirmDialogConfig] = useState<{
    title: string;
    message: string;
    confirmText: string;
    onConfirm: () => Promise<void> | void;
    type: 'delete' | 'warning' | 'info';
  } | null>(null);
  
  const [aiStatus, setAiStatus] = useState<'online' | 'offline' | 'checking'>('checking');
  const [useLocalAI, setUseLocalAI] = useState(false);
  const [localModelStatus, setLocalModelStatus] = useState<'available' | 'unavailable' | 'checking'>('checking');

  // Get current session
  const currentSession = useMemo(() => 
    sessions.find(s => s.id === currentSessionId),
    [sessions, currentSessionId]
  );

  // Backup messages to localStorage
  const backupMessagesToLocalStorage = () => {
    try {
      if (sessions.length > 0) {
        const allMessages: Message[] = [];
        sessions.forEach(session => {
          if (session.messages && session.messages.length > 0) {
            allMessages.push(...session.messages);
          }
        });
        
        if (allMessages.length > 0) {
          const backupData = {
            sessions: sessions.map(session => ({
              id: session.id,
              title: session.title,
              messages: session.messages.slice(-20) // Keep last 20 messages per session
            })),
            currentSessionId,
            backedUpAt: new Date().toISOString(),
            count: allMessages.length,
            timestamp: Date.now()
          };
          
          localStorage.setItem('cyber_advisor_message_backup', JSON.stringify(backupData));
          console.log(`Backed up ${allMessages.length} messages from ${sessions.length} sessions`);
        }
      }
    } catch (error) {
      console.error('Backup failed:', error);
    }
  };

  // Restore messages from localStorage
  const restoreMessagesFromLocalStorage = () => {
    try {
      const backup = localStorage.getItem('cyber_advisor_message_backup');
      if (!backup) {
        return;
      }
      
      const backupData = JSON.parse(backup);
      
      if (backupData.sessions && Array.isArray(backupData.sessions) && backupData.sessions.length > 0) {
        console.log(`Found ${backupData.sessions.length} sessions in backup`);
        
        const restoredSessions = backupData.sessions.map((sessionData: any) => ({
          id: sessionData.id || `restored_${Date.now()}`,
          _id: sessionData.id || `restored_${Date.now()}`,
          title: sessionData.title || (language === 'my' ? 'ပြန်လည်ထူထောင်ထားသော စကားပြော' : 'Restored Conversation'),
          mode: 'normal',
          lastUpdated: Date.now(),
          quizActive: false,
          quizFinished: false,
          messages: sessionData.messages || []
        }));
        
        if (restoredSessions.length > 0) {
          setSessions(restoredSessions);
          if (backupData.currentSessionId) {
            setCurrentSessionId(backupData.currentSessionId);
          } else {
            setCurrentSessionId(restoredSessions[0].id);
          }
          console.log('Restored sessions from localStorage backup');
        }
      }
    } catch (error) {
      console.error('Restore failed:', error);
    }
  };

  // Enhanced AI status checking
  useEffect(() => {
    const checkAIStatus = async () => {
      try {
        setAiStatus('checking');
        const geminiAvailable = await checkGeminiAvailable();
        
        if (geminiAvailable) {
          setAiStatus('online');
          setUseLocalAI(false);
        } else {
          setAiStatus('offline');
          setUseLocalAI(true);
        }
      } catch (error) {
        console.log('Gemini API is offline, falling back to local AI');
        setAiStatus('offline');
        setUseLocalAI(true);
      }
    };
    
    const checkLocalModels = async () => {
      try {
        setLocalModelStatus('checking');
        const ollamaAvailable = await checkOllamaAvailable();
        
        if (ollamaAvailable) {
          setLocalModelStatus('available');
        } else {
          setLocalModelStatus('unavailable');
        }
      } catch (error) {
        setLocalModelStatus('unavailable');
      }
    };
    
    checkAIStatus();
    checkLocalModels();
    
    const interval = setInterval(() => {
      checkAIStatus();
    }, 30000);
    
    return () => clearInterval(interval);
  }, []);

  // Initial Load - Load data from multiple sources
  useEffect(() => {
    const loadInitialData = async () => {
      const token = localStorage.getItem('cyber_token');
      const storedUser = localStorage.getItem('cyberguard_user');
      
      // Check for logout backup first
      const logoutBackup = localStorage.getItem('cyber_logout_backup');
      if (logoutBackup) {
        try {
          const logoutData = JSON.parse(logoutBackup);
          if (logoutData.isLogoutBackup && logoutData.messages && logoutData.messages.length > 0) {
            // Create a session from logout backup
            const restoredSession: ChatSession = {
              id: 'restored_session',
              _id: 'restored_session',
              title: logoutData.sessionTitle || (language === 'my' ? 'အရင်စကားပြော' : 'Previous Conversation'),
              mode: 'normal',
              lastUpdated: Date.now(),
              quizActive: false,
              quizFinished: false,
              messages: logoutData.messages.slice(-50)
            };
            
            setSessions([restoredSession]);
            setCurrentSessionId('restored_session');
            localStorage.removeItem('cyber_logout_backup');
            console.log('Loaded messages from logout backup');
          }
        } catch (e) {
          console.error('Error parsing logout backup:', e);
        }
      }
      
      // Load user if exists
      if (storedUser && token) {
        setUser(JSON.parse(storedUser));
        
        try {
          // Try to load sessions from backend first
          await loadSessions(token);
        } catch (error) {
          console.error('Failed to load from backend, trying localStorage:', error);
          // If backend fails, try localStorage
          restoreMessagesFromLocalStorage();
        }
      } else {
        // No user logged in, try localStorage
        restoreMessagesFromLocalStorage();
      }
      
      // Set dark mode
      if (window.matchMedia('(prefers-color-scheme: dark)').matches) {
        setDarkMode(true);
      }
    };
    
    loadInitialData();
  }, []);

  // Save messages to localStorage when they change
  useEffect(() => {
    if (sessions.length > 0) {
      backupMessagesToLocalStorage();
    }
  }, [sessions, currentSessionId]);

  // Save sessions to localStorage for quick restore
  useEffect(() => {
    if (sessions.length > 0 && user) {
      localStorage.setItem(`cyberguard_sessions_${user.id || user.name}`, JSON.stringify({
        sessions: sessions.map(s => ({
          id: s.id,
          title: s.title,
          messages: s.messages.slice(-10) // Keep only recent messages
        })),
        currentSessionId,
        lastUpdated: Date.now()
      }));
    }
  }, [sessions, currentSessionId, user]);

  // Backup to localStorage periodically
  useEffect(() => {
    const backupInterval = setInterval(() => {
      backupMessagesToLocalStorage();
    }, 2 * 60 * 1000); // Every 2 minutes
    
    return () => clearInterval(backupInterval);
  }, []);

  // Load sessions from backend
  const loadSessions = async (token: string) => {
    try {
      console.log('Loading sessions from backend...');
      const res = await fetch(`${BACKEND_URL}/api/sessions`, {
        headers: { Authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(10000) // 10 second timeout
      });
      
      if (!res.ok) {
        throw new Error(`Failed to load sessions: ${res.status}`);
      }
      
      const data = await res.json();
      
      if (!Array.isArray(data)) {
        console.error('Sessions data is not an array:', data);
        return;
      }

      const mapped: ChatSession[] = [];
      
      for (const s of data) {
        try {
          // Load messages for each session
          const msgRes = await fetch(`${BACKEND_URL}/api/sessions/${s._id}/messages`, {
            headers: { Authorization: `Bearer ${token}` },
          });
          
          if (msgRes.ok) {
            const msgs = await msgRes.json();
            const messagesArray = Array.isArray(msgs) ? msgs : [];
            
            const session: ChatSession = {
              id: s._id,
              _id: s._id,
              title: s.title,
              mode: s.mode || 'normal',
              lastUpdated: new Date(s.lastUpdated).getTime(),
              quizActive: s.quizActive || false,
              quizFinished: s.quizFinished || false,
              messages: messagesArray.map((m: any) => ({
                id: m._id || Date.now().toString(),
                _id: m._id,
                role: m.role,
                content: m.content,
                type: m.type,
                quizData: m.quizData ? {
                  ...m.quizData,
                  userSelectedIndex: m.quizData.userSelectedIndex
                } : undefined,
                analysisData: m.analysisData,
                timestamp: new Date(m.timestamp).getTime(),
                attachments: m.attachments,
              }) as Message),
            };
            mapped.push(session);
          } else {
            console.warn(`Failed to load messages for session ${s._id}: ${msgRes.status}`);
          }
        } catch (error) {
          console.error(`Error loading messages for session ${s._id}:`, error);
        }
      }

      mapped.sort((a, b) => b.lastUpdated - a.lastUpdated);
      
      setSessions(mapped);
      
      if (mapped.length > 0 && !currentSessionId) {
        setCurrentSessionId(mapped[0].id);
        setChatMode(mapped[0].mode || 'normal');
      }
      
      if (currentSessionId) {
        const currentSession = mapped.find(s => s.id === currentSessionId);
        if (currentSession) {
          setChatMode(currentSession.mode || 'normal');
          
          if (currentSession.mode === 'quiz' && currentSession.quizFinished) {
            setTimeout(() => {
              setChatMode('normal');
              resetQuizState();
            }, 100);
          }
        }
      }
      
      console.log(`Loaded ${mapped.length} sessions from backend`);
    } catch (error) {
      console.error('Failed to load sessions from backend:', error);
      // If backend fails, try localStorage
      restoreMessagesFromLocalStorage();
    }
  };

  // Auto-resize textarea
  useEffect(() => {
    const textarea = inputRef.current;
    if (!textarea) return;

    const resizeTextarea = () => {
      textarea.style.height = 'auto';
      textarea.style.height = Math.min(textarea.scrollHeight, 120) + 'px';
    };

    textarea.addEventListener('input', resizeTextarea);
    return () => textarea.removeEventListener('input', resizeTextarea);
  }, []);

  // Permission checking function
  const checkPermission = (action: 'edit' | 'delete' | 'search'): boolean => {
    const permissionMap = {
      edit: 'edit_chats',
      delete: 'delete_chats',
      search: 'search_chats',
    };
    
    const requiredPermission = permissionMap[action];
    
    if (!hasPermission(requiredPermission)) {
      setConfirmDialogConfig({
        title: language === 'my' ? 'ခွင့်ပြုချက် လိုအပ်သည်' : 'Permission Required',
        message: language === 'my' 
          ? `ဤလုပ်ဆောင်ချက်အတွက် "${requiredPermission}" ခွင့်ပြုချက် လိုအပ်ပါသည်။`
          : `"${requiredPermission}" permission is required for this action.`,
        confirmText: language === 'my' ? 'ခွင့်ပြုချက်များ ကြည့်ရန်' : 'View Permissions',
        onConfirm: () => {
          setShowPermissionSettings(true);
          setShowConfirmDialog(false);
        },
        type: 'warning'
      });
      setShowConfirmDialog(true);
      return false;
    }
    return true;
  };

  // Save permissions function
  const handleSavePermissions = (newPermissions: string[]) => {
    localStorage.setItem('cyberguard_permissions', JSON.stringify(newPermissions));
    
    alert(language === 'my' 
      ? 'ခွင့်ပြုချက်များ သိမ်းဆည်းပြီးပါပြီ။ စာမျက်နှာ ပြန်လည်စတင်ရန် လိုအပ်နိုင်ပါသည်။'
      : 'Permissions saved. You may need to refresh the page.'
    );
    
    setShowPermissionSettings(false);
    window.location.reload();
  };

  // Filtered sessions
  const filteredSessions = useMemo(() => {
    if (!searchQuery) return sessions;

    const query = searchQuery.toLowerCase();
    return sessions.filter(session =>
      session.title.toLowerCase().includes(query) ||
      session.messages.some(msg =>
        msg.content.toLowerCase().includes(query)
      )
    );
  }, [sessions, searchQuery]);

  // Show permission dialog on first visit
  useEffect(() => {
    const hasSeenPermissions = localStorage.getItem('cyberguard_permissions_seen');
    
    if (!hasSeenPermissions) {
      const timer = setTimeout(() => {
        setShowPermissionDialog(true);
      }, 1000);
      
      return () => clearTimeout(timer);
    }
  }, []);

  const handleAcceptPermissions = (selectedPermissions?: string[]) => {
    localStorage.setItem('cyberguard_permissions_seen', 'true');
    
    const defaultPermissions = ['edit_chats', 'delete_chats', 'search_chats', 'manage_sessions'];
    const permissionsToSave = selectedPermissions || defaultPermissions;
    localStorage.setItem('cyberguard_permissions', JSON.stringify(permissionsToSave));
    
    setShowPermissionDialog(false);
    
    alert(language === 'my' 
      ? 'ကျေးဇူးတင်ပါသည်။ ခွင့်ပြုချက်များ လက်ခံပြီးပါပြီ။' 
      : 'Thank you! Permissions accepted.');
  };

  const handleClosePermissions = () => {
    localStorage.setItem('cyberguard_permissions_seen', 'true');
    setShowPermissionDialog(false);
  };

  // Handle viewing a lesson
  const handleViewLesson = (lessonId: string) => {
    const lesson = lessons.find(l => l.id === lessonId || l.lessonId === lessonId);
    if (lesson) {
      setViewingLesson(lesson);
      setShowLearningDashboard(false);
    } else {
      console.error('Lesson not found with ID:', lessonId);
      alert(language === 'my' 
        ? 'သင်ခန်းစာ မတွေ့ပါ။' 
        : 'Lesson not found.'
      );
    }
  };

  // Handle viewing a quiz
  const handleViewQuiz = async (lessonId: string) => {
    const token = localStorage.getItem('cyber_token');
    if (!token) return;

    try {
      console.log('Fetching quiz for lesson:', lessonId);
      let response = await fetch(`${BACKEND_URL}/api/learning/lessons/${lessonId}/quiz?language=${language}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      
      if (!response.ok && response.status === 404) {
        console.log('First endpoint failed, trying alternative...');
        const orderMatch = lessonId.match(/lesson_(\d+)/);
        if (orderMatch) {
          const orderNum = parseInt(orderMatch[1]);
          response = await fetch(`${BACKEND_URL}/api/learning/lessons/order/${orderNum}/quiz?language=${language}`, {
            headers: { Authorization: `Bearer ${token}` },
          });
        }
      }
      
      if (response.ok) {
        const data = await response.json();
        console.log('Quiz data received:', data);
        if (data.success && data.quiz) {
          setViewingQuiz(data.quiz);
          setShowLearningDashboard(false);
        } else {
          console.error('No quiz data in response:', data);
          alert(language === 'my' 
            ? 'ပဟေဠိ မရှိပါ။' 
            : 'No quiz available for this lesson.'
          );
        }
      } else {
        console.error('Failed to load quiz:', response.status);
        alert(language === 'my' 
          ? 'ပဟေဠိ ဖွင့်ရာတွင် အမှားတစ်ခု ဖြစ်နေပါသည်။' 
          : 'Failed to load quiz. Please try again.'
        );
      }
    } catch (error) {
      console.error('Network error loading quiz:', error);
      alert(language === 'my' 
        ? 'ဆာဗာနှင့် ချိတ်ဆက်ရာတွင် အမှားတစ်ခု ဖြစ်နေပါသည်။' 
        : 'Network error while connecting to server.'
      );
    }
  };

  const handleQuizSubmit = async (answers: Array<{questionId: string, selectedIndex: number}>) => {
    const token = localStorage.getItem('cyber_token');
    if (!viewingQuiz) return;

    try {
      console.log('Submitting quiz for lesson:', viewingQuiz.lessonId);
      
      let response = await fetch(`${BACKEND_URL}/api/learning/lessons/${viewingQuiz.lessonId}/quiz/submit`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          answers,
          language
        }),
      });
      
      if (response.ok) {
        const data = await response.json();
        console.log('Quiz submission response:', data);
        
        if (data.success) {
          setQuizResults(data);
          
          setLessons(prev => prev.map(lesson => 
            lesson.id === viewingQuiz.lessonId || lesson.lessonId === viewingQuiz.lessonId
              ? { ...lesson, completed: true, score: data.score } 
              : lesson
          ));
          
          await loadUserProgress();
          
          alert(language === 'my' 
            ? `ပဟေဠိ ပြီးဆုံးပါပြီ!\n\n📊 ရမှတ်: ${data.score}%\n✅ မှန်သောအဖြေ: ${data.correct}/${data.total}` 
            : `Quiz completed!\n\n📊 Score: ${data.score}%\n✅ Correct Answers: ${data.correct}/${data.total}`
          );
        }
      } else {
        const errorText = await response.text();
        console.error('Failed to submit quiz:', response.status, errorText);
      }
    } catch (error) {
      console.error('Network error submitting quiz:', error);
    }
  };

  // Handle back from lesson/quiz
  const handleBackToDashboard = () => {
    setViewingLesson(null);
    setViewingQuiz(null);
    setQuizResults(null);
    setShowLearningDashboard(true);
  };

  // Keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
        e.preventDefault();
      }
      
      if (e.key === 'Escape') {
        if (searchQuery) setSearchQuery('');
        if (editingSessionId) {
          setEditingSessionId(null);
          setEditingTitle('');
        }
      }
    };
    
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [searchQuery, editingSessionId]);

  // Dark mode toggle
  useEffect(() => {
    if (darkMode) document.documentElement.classList.add('dark');
    else document.documentElement.classList.remove('dark');
  }, [darkMode]);

  // Auto-scroll to bottom
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [sessions, currentSessionId, isLoading]);

  // Load lessons
  const loadLessons = async () => {
    const token = localStorage.getItem('cyber_token');
    if (!token) return;

    try {
      console.log('Loading lessons...');
      const response = await fetch(`${BACKEND_URL}/api/learning/lessons?language=${language}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      
      console.log('Lessons response status:', response.status);
      
      if (response.ok) {
        const data = await response.json();
        console.log('Full lessons response:', data);
        
        if (data.success && data.lessons) {
          const lessonsArray = Array.isArray(data.lessons) ? data.lessons : [];
          
          const processedLessons = lessonsArray.map((lesson: any, index: number) => {
            if (!lesson) {
              return {
                id: `lesson_${index}_fallback`,
                lessonId: `lesson_${index}_fallback`,
                title: language === 'my' ? 'အမည်မရှိသင်ခန်းစာ' : 'Untitled Lesson',
                titleMy: 'အမည်မရှိသင်ခန်းစာ',
                content: '',
                contentMy: '',
                summary: '',
                summaryMy: '',
                category: 'General',
                difficulty: 'Beginner',
                order: index + 1,
                estimatedTime: 10,
                completed: false,
                score: 0,
                keyPoints: [],
                keyPointsMy: [],
                lastAccessed: null
              };
            }
            
            const safeLesson = lesson || {};
            
            return {
              id: safeLesson.id || safeLesson.lessonId || `lesson_${index}`,
              lessonId: safeLesson.lessonId || safeLesson.id || `lesson_${index}`,
              title: safeLesson.title || '',
              titleMy: safeLesson.titleMy || safeLesson.title || '',
              content: safeLesson.content || '',
              contentMy: safeLesson.contentMy || safeLesson.content || '',
              summary: safeLesson.summary || '',
              summaryMy: safeLesson.summaryMy || safeLesson.summary || '',
              category: safeLesson.category || 'General',
              difficulty: safeLesson.difficulty || 'Beginner',
              order: safeLesson.order || index + 1,
              estimatedTime: safeLesson.estimatedTime || 10,
              completed: safeLesson.completed || false,
              score: safeLesson.score || 0,
              keyPoints: Array.isArray(safeLesson.keyPoints) ? safeLesson.keyPoints : [],
              keyPointsMy: Array.isArray(safeLesson.keyPointsMy) ? safeLesson.keyPointsMy : (Array.isArray(safeLesson.keyPoints) ? safeLesson.keyPoints : []),
              lastAccessed: safeLesson.lastAccessed || null
            };
          });
          
          console.log(`Processed ${processedLessons.length} lessons`);
          
          if (processedLessons.length > 0) {
            console.log('First processed lesson:', processedLessons[0]);
          }
          
          setLessons(processedLessons);
        } else {
          console.error('No lessons found in response or success is false');
          setLessons([]);
        }
      } else {
        console.error('Failed to load lessons:', response.status);
        setLessons([]);
      }
    } catch (error) {
      console.error('Failed to load lessons:', error);
      setLessons([]);
    }
  };

  // Load user progress
  const loadUserProgress = async () => {
    const token = localStorage.getItem('cyber_token');
    if (!token) return;

    try {
      const response = await fetch(`${BACKEND_URL}/api/learning/progress?language=${language}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      
      if (response.ok) {
        const data = await response.json();
        if (data.success) {
          setUserProgress(data);
        }
      }
    } catch (error) {
      console.error('Failed to load progress:', error);
    }
  };

  // Load a specific lesson
  const loadLesson = async (lessonId: string) => {
    const token = localStorage.getItem('cyber_token');
    
    if (!token) {
      console.error('No authentication token found');
      alert(language === 'my' 
        ? 'အတည်ပြုချက် မရှိပါ။ ကျေးဇူးပြု၍ ပြန်လည်ဝင်ရောက်ပါ။' 
        : 'Not authenticated. Please log in again.'
      );
      return;
    }

    if (!lessonId) {
      console.error('Invalid lesson ID:', lessonId);
      alert(language === 'my' 
        ? 'သင်ခန်းစာ ID မရှိပါ။' 
        : 'Lesson ID is missing.'
      );
      return;
    }

    try {
      console.log('Loading lesson with ID:', lessonId);
      
      let orderNum = 1;
      
      if (lessonId.includes('lesson_')) {
        const match = lessonId.match(/lesson_(\d+)/);
        if (match) {
          orderNum = parseInt(match[1]) + 1;
          console.log(`Converted ${lessonId} to order ${orderNum}`);
        }
      } else {
        const parsed = parseInt(lessonId);
        if (!isNaN(parsed) && parsed > 0) {
          orderNum = parsed;
        }
      }

      const apiUrl = `${BACKEND_URL}/api/learning/lessons/order/${orderNum}?language=${language}`;
      console.log('API URL:', apiUrl);
      
      const response = await fetch(apiUrl, {
        headers: { 
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
      });
      
      console.log('Lesson response status:', response.status);
      
      if (response.ok) {
        const data = await response.json();
        console.log('Lesson data received:', data);
        
        if (data.success && data.lesson) {
          setSelectedLesson(data.lesson);
          
          let lessonContent = '';
          if (language === 'my') {
            lessonContent = `📚 ${data.lesson.title}\n\n${data.lesson.content}`;
            
            if (data.lesson.keyPoints && data.lesson.keyPoints.length > 0) {
              lessonContent += `\n\n🔑 အဓိက အချက်များ:\n`;
              data.lesson.keyPoints.forEach((kp: string, i: number) => {
                lessonContent += `${i + 1}. ${kp}\n`;
              });
            }
          } else {
            lessonContent = `📚 ${data.lesson.title}\n\n${data.lesson.content}`;
            
            if (data.lesson.keyPoints && data.lesson.keyPoints.length > 0) {
              lessonContent += `\n\n🔑 Key Points:\n`;
              data.lesson.keyPoints.forEach((kp: string, i: number) => {
                lessonContent += `${i + 1}. ${kp}\n`;
              });
            }
          }
          
          handleSend(lessonContent, data.lesson.title, 'learning');
        } else {
          throw new Error(data.error || 'Invalid response format');
        }
      } else {
        const errorData = await response.json();
        console.error('Server error:', errorData);
        
        let errorMessage = language === 'my' 
          ? 'သင်ခန်းစာ ဖွင့်ရာတွင် အမှားတစ်ခု ဖြစ်နေပါသည်။' 
          : 'Failed to load lesson.';
          
        if (errorData.error) {
          errorMessage += ` ${errorData.error}`;
        }
        
        alert(errorMessage);
        
        const localLesson = lessons.find(l => 
          l.id === lessonId || 
          l.lessonId === lessonId || 
          l.order === orderNum
        );
        
        if (localLesson) {
          console.log('Using local lesson as fallback');
          setSelectedLesson(localLesson);
        }
      }
    } catch (error: any) {
      console.error('Network error loading lesson:', error);
      
      alert(language === 'my' 
        ? 'ဆာဗာနှင့် ချိတ်ဆက်ရာတွင် အမှားတစ်ခု ဖြစ်နေပါသည်။ ကျေးဇူးပြု၍ ပြန်ကြိုးစားပါ။' 
        : 'Network error while connecting to server. Please try again.'
      );
    }
  };

  // Edit session function
  const handleEditSession = async (sessionId: string) => {
    if (!checkPermission('edit')) return;
    
    const session = sessions.find(s => s.id === sessionId);
    if (!session) return;
    
    setEditingSessionId(sessionId);
    setEditingTitle(session.title);
  };

  const saveEditedSession = async () => {
    if (!editingSessionId || !editingTitle.trim()) return;
    
    const token = localStorage.getItem('cyber_token');
    if (!token) return;
    
    try {
      const response = await fetch(`${BACKEND_URL}/api/sessions/${editingSessionId}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
        },
        body: JSON.stringify({ title: editingTitle.trim() }),
      });
      
      if (response.ok) {
        setSessions(prev => prev.map(session =>
          session.id === editingSessionId
            ? { ...session, title: editingTitle.trim() }
            : session
        ));
        
        setEditingSessionId(null);
        setEditingTitle('');
        
        setConfirmDialogConfig({
          title: language === 'my' ? 'အောင်မြင်ပါသည်' : 'Success',
          message: language === 'my' 
            ? 'စကားပြောအမည် ပြောင်းလဲပြီးပါပြီ။'
            : 'Chat name changed successfully.',
          confirmText: language === 'my' ? 'အိုကေ' : 'OK',
          onConfirm: () => setShowConfirmDialog(false),
          type: 'info'
        });
        setShowConfirmDialog(true);
      } else {
        const error = await response.json();
        setConfirmDialogConfig({
          title: language === 'my' ? 'အမှားတစ်ခုဖြစ်နေသည်' : 'Error',
          message: language === 'my' 
            ? `အမည်ပြောင်းရာတွင် အမှားဖြစ်နေပါသည်: ${error.error || 'Unknown error'}`
            : `Failed to rename: ${error.error || 'Unknown error'}`,
          confirmText: language === 'my' ? 'အိုကေ' : 'OK',
          onConfirm: () => setShowConfirmDialog(false),
          type: 'warning'
        });
        setShowConfirmDialog(true);
      }
    } catch (error) {
      console.error('Failed to edit session:', error);
      setConfirmDialogConfig({
        title: language === 'my' ? 'အမှားတစ်ခုဖြစ်နေသည်' : 'Error',
        message: language === 'my' 
          ? 'အမည်ပြောင်းရာတွင် အမှားဖြစ်နေပါသည်'
          : 'Failed to rename chat',
        confirmText: language === 'my' ? 'အိုကေ' : 'OK',
        onConfirm: () => setShowConfirmDialog(false),
        type: 'warning'
      });
      setShowConfirmDialog(true);
    }
  };

  const handleDeleteSession = async (sessionId: string) => {
    if (!checkPermission('delete')) return;
    
    setConfirmDialogConfig({
      title: language === 'my' ? 'စကားပြောဖျက်မည်' : 'Delete Chat',
      message: language === 'my' 
        ? 'ဤစကားပြောကို ဖျက်မည်မှာ သေချာပါသလား? ဤလုပ်ဆောင်ချက်ကို ပြန်လည်ပြင်ဆင်၍ မရပါ။'
        : 'Are you sure you want to delete this chat? This action cannot be undone.',
      confirmText: language === 'my' ? 'ဖျက်မည်' : 'Delete',
      onConfirm: async () => {
        await performDeleteSession(sessionId);
      },
      type: 'delete'
    });
    setShowConfirmDialog(true);
  };

  const performDeleteSession = async (sessionId: string) => {
    const token = localStorage.getItem('cyber_token');
    if (!token) {
      setShowConfirmDialog(false);
      return;
    }

    try {
      const response = await fetch(`${BACKEND_URL}/api/sessions/${sessionId}`, {
        method: 'DELETE',
        headers: {
          'Authorization': `Bearer ${token}`,
        },
      });
      
      if (response.ok) {
        setSessions(prev => prev.filter(session => session.id !== sessionId));
        
        if (currentSessionId === sessionId) {
          const remainingSessions = sessions.filter(s => s.id !== sessionId);
          if (remainingSessions.length > 0) {
            setCurrentSessionId(remainingSessions[0].id);
            setChatMode(remainingSessions[0].mode || 'normal');
          } else {
            await createNewSession();
          }
        }
        
        setConfirmDialogConfig({
          title: language === 'my' ? 'အောင်မြင်ပါသည်' : 'Success',
          message: language === 'my' 
            ? 'စကားပြောကို အောင်မြင်စွာ ဖျက်လိုက်ပါပြီ။'
            : 'Chat deleted successfully.',
          confirmText: language === 'my' ? 'အိုကေ' : 'OK',
          onConfirm: () => setShowConfirmDialog(false),
          type: 'info'
        });
      } else {
        const error = await response.json();
        setConfirmDialogConfig({
          title: language === 'my' ? 'အမှားတစ်ခုဖြစ်နေသည်' : 'Error',
          message: language === 'my' 
            ? `ဖျက်ရာတွင် အမှားဖြစ်နေပါသည်: ${error.error || 'Unknown error'}`
            : `Failed to delete: ${error.error || 'Unknown error'}`,
          confirmText: language === 'my' ? 'အိုကေ' : 'OK',
          onConfirm: () => setShowConfirmDialog(false),
          type: 'warning'
        });
      }
    } catch (error) {
      console.error('Failed to delete session:', error);
      setConfirmDialogConfig({
        title: language === 'my' ? 'အမှားတစ်ခုဖြစ်နေသည်' : 'Error',
        message: language === 'my' 
          ? 'စကားပြောဖျက်ရာတွင် အမှားဖြစ်နေပါသည်'
          : 'Failed to delete chat',
        confirmText: language === 'my' ? 'အိုကေ' : 'OK',
        onConfirm: () => setShowConfirmDialog(false),
        type: 'warning'
      });
    }
  };

  const autoSetChatTitle = async (sessionId: string, userMessage: string, aiResponse: string) => {
    const token = localStorage.getItem('cyber_token');
    if (!token) return;
    
    const session = sessions.find(s => s.id === sessionId);
    if (!session || session.messages.length > 2) return;
    
    let title = '';
    
    if (userMessage.length > 0) {
      title = userMessage.substring(0, 30);
      if (userMessage.length > 30) {
        title += '...';
      }
    }
    
    if (title.length < 5 && aiResponse.length > 0) {
      const sentences = aiResponse.split(/[.!?]+/);
      if (sentences.length > 0) {
        title = sentences[0].substring(0, 30);
        if (sentences[0].length > 30) {
          title += '...';
        }
      }
    }
    
    if (title.length < 3) {
      title = language === 'my' ? 'စကားပြောအသစ်' : 'New Conversation';
    }
    
    try {
      const response = await fetch(`${BACKEND_URL}/api/sessions/${sessionId}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
        },
        body: JSON.stringify({ title }),
      });
      
      if (response.ok) {
        setSessions(prev => prev.map(session =>
          session.id === sessionId
            ? { ...session, title }
            : session
        ));
      }
    } catch (error) {
      console.error('Failed to update session title:', error);
    }
  };

  const createNewSession = async () => {
    const token = localStorage.getItem('cyber_token');
    if (!token) return;

    resetQuizState();

    try {
      const sessionId = `session_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
      
      const res = await fetch(`${BACKEND_URL}/api/sessions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ 
          id: sessionId,
          title: 'New Conversation',
          mode: 'normal'
        }),
      });

      if (!res.ok) {
        const errorText = await res.text();
        console.error('Session creation error:', errorText);
        throw new Error(`Failed to create session: ${res.status} - ${errorText}`);
      }

      const data = await res.json();
      
      if (!data._id) {
        throw new Error('Invalid session ID returned from server');
      }

      const newSession: ChatSession = {
        id: data._id,
        _id: data._id,
        title: data.title || 'New Conversation',
        mode: data.mode || 'normal',
        lastUpdated: Date.now(),
        messages: [],
      };

      setSessions(prev => [newSession, ...prev]);
      setCurrentSessionId(newSession.id);
      setChatMode('normal');
    } catch (error: any) {
      console.error('Failed to create new session:', error);
      alert(language === 'my' 
        ? 'စကားပြောအသစ် ဖန်တီးရာတွင် အမှားတစ်ခု ဖြစ်နေပါသည်။' 
        : `Failed to create new session: ${error.message}`);
    }
  };

  const handleLogin = (userData: User, token: string) => {
    setUser(userData);
    localStorage.setItem('cyberguard_user', JSON.stringify(userData));
    localStorage.setItem('cyber_token', token);
    loadSessions(token);
  };

  const handleLogout = () => {
    // Get the current session messages before clearing
    const currentSession = sessions.find(s => s.id === currentSessionId);
    const messagesToPreserve = currentSession?.messages || [];
    
    // Save messages to a special logout backup
    if (messagesToPreserve.length > 0) {
      const logoutBackup = {
        messages: messagesToPreserve,
        backedUpAt: new Date().toISOString(),
        sessionTitle: currentSession?.title || 'Previous Conversation',
        language: language,
        isLogoutBackup: true
      };
      
      localStorage.setItem('cyber_logout_backup', JSON.stringify(logoutBackup));
    }
    
    // Clear user-specific data
    setUser(null);
    setSessions([]);
    setCurrentSessionId(null);
    localStorage.removeItem('cyberguard_user');
    localStorage.removeItem('cyber_token');
    localStorage.removeItem('cyberguard_sessions');
    
    // KEEP the main backup
    // DO NOT remove 'cyber_advisor_message_backup'
    
    resetQuizState();
    setChatMode('normal');
    setIsQuizAnswered(false);
  };

  const resetQuizState = () => {
    setQuizSessionId(null);
    setQuizQuestions([]);
    setQuizAnswers([]);
    setCurrentQuizIndex(0);
    setQuizFinished(false);
    setQuizScore(null);
    setQuizFeedback('');
    setIsQuizAnswered(false);
  };

  const startQuiz = async () => {
    if (!user || !currentSessionId) return;
    
    const token = localStorage.getItem('cyber_token');
    if (!token) return;

    resetQuizState();
    setChatMode('quiz');
    setIsQuizAnswered(false);

    try {
      const response = await fetch(`${BACKEND_URL}/api/quiz/start`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          sessionId: currentSessionId,
          totalQuestions: TOTAL_QUIZ_QUESTIONS,
          language: language
        }),
      });

      if (!response.ok) {
        throw new Error(`Quiz start failed: ${response.status}`);
      }

      const data = await response.json();
      
      if (data.success) {
        setQuizSessionId(data.sessionId);
        setQuizQuestions([data.question]);
        
        const userMessage: Message = {
          id: Date.now().toString(),
          role: 'user',
          content: language === 'my' ? 'ပဟေဠိ စတင်မည်' : 'Start Quiz',
          type: MessageType.TEXT,
          timestamp: Date.now(),
        };

        const aiMessage: Message = {
          id: (Date.now() + 1).toString(),
          role: 'model',
          content: language === 'my' ? 'ပဟေဠိ စတင်ပါပြီ။ ပထမမေးခွန်းကို ဖြေဆိုပါ။' : 'Quiz started. Answer the first question.',
          type: MessageType.QUIZ,
          timestamp: Date.now(),
          quizData: data.question
        };

        const activeSessionIndex = sessions.findIndex(s => s.id === currentSessionId);
        if (activeSessionIndex !== -1) {
          const updatedSessions = [...sessions];
          updatedSessions[activeSessionIndex].messages.push(userMessage, aiMessage);
          updatedSessions[activeSessionIndex].title = language === 'my' ? 'ဆိုက်ဘာ လုံခြုံရေး ပဟေဠိ' : 'Cybersecurity Quiz';
          updatedSessions[activeSessionIndex].mode = 'quiz';
          updatedSessions[activeSessionIndex].quizActive = true;
          setSessions(updatedSessions);
        }
      } else {
        throw new Error('Quiz start returned unsuccessful');
      }
    } catch (error) {
      console.error('Failed to start quiz:', error);
      alert(language === 'my' 
        ? 'ပဟေဠိ စတင်ရာတွင် အမှားတစ်ခု ဖြစ်နေပါသည်။' 
        : 'Failed to start quiz. Please try again.');
      setChatMode('normal');
    }
  };

  const handleQuizAnswer = async (answerText: string, isCorrect: boolean) => {
    if (!currentSessionId || !currentSession) return;
    
    if (isQuizAnswered) {
      console.log('Quiz already answered for this question');
      return;
    }
    
    setIsQuizAnswered(true);
    
    const token = localStorage.getItem('cyber_token');
    if (!token) return;

    const quizMessages = currentSession.messages.filter(msg => msg.type === MessageType.QUIZ);
    const lastQuizMessage = quizMessages[quizMessages.length - 1];
    
    if (!lastQuizMessage || !lastQuizMessage.quizData) {
      setIsQuizAnswered(false);
      return;
    }

    const currentQuestion = lastQuizMessage.quizData;
    const selectedIndex = currentQuestion.options?.findIndex(opt => opt === answerText) ?? -1;

    try {
      const response = await fetch(`${BACKEND_URL}/api/quiz/answer`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          sessionId: currentSessionId,
          questionId: currentQuestion._id,
          selectedIndex: selectedIndex,
          language: language
        }),
      });

      if (!response.ok) {
        throw new Error(`Quiz answer submission failed: ${response.status}`);
      }

      const data = await response.json();
      
      setCurrentQuizIndex(prev => {
        const newIndex = prev + 1;
        return newIndex >= TOTAL_QUIZ_QUESTIONS ? prev : newIndex;
      });
      
      if (data.finished) {
        setQuizFinished(true);
        setQuizScore({ score: data.score || 0, total: TOTAL_QUIZ_QUESTIONS });
        setQuizFeedback(data.feedback || '');
        
        await loadSessions(token);
        
        setTimeout(() => {
          resetQuizState();
          setChatMode('normal');
        }, 2000);
      } else {
        await loadSessions(token);
        setTimeout(() => {
          setIsQuizAnswered(false);
        }, 500);
      }
    } catch (error) {
      console.error('Failed to submit answer:', error);
      alert(language === 'my' 
        ? 'အဖြေတင်သွင်းရာတွင် အမှားတစ်ခု ဖြစ်နေပါသည်။' 
        : 'Failed to submit answer. Please try again.');
      setIsQuizAnswered(false);
    }
  };

  const handleModeChange = async (newMode: ChatMode) => {
    if (chatMode === newMode) return;
    
    const currentSession = sessions.find(s => s.id === currentSessionId);
    
    if (currentSession?.mode === 'quiz' && currentSession?.quizActive && !currentSession?.quizFinished) {
      alert(language === 'my' 
        ? 'ပဟေဠိ မပြီးဆုံးသေးပါ။ ကျေးဇူးပြု၍ ပဟေဠိကို အပြီးသတ်ပါ။' 
        : 'Quiz is not finished yet. Please complete the quiz first.');
      return;
    }
    
    if (chatMode === 'quiz' && newMode !== 'quiz') {
      resetQuizState();
    }
    
    setChatMode(newMode);
    
    if (currentSessionId) {
      const updatedSessions = sessions.map(session => 
        session.id === currentSessionId 
          ? { ...session, mode: newMode }
          : session
      );
      setSessions(updatedSessions);
    }
    
    if (newMode === 'quiz') {
      startQuiz();
    } else if (newMode === 'analysis') {
      const instructionMessage: Message = {
        id: Date.now().toString(),
        role: 'model',
        content: language === 'my' 
          ? "🔍 ဆိုက်ဘာ လုံခြုံရေး စစ်ဆေးခြင်း\n\nကျေးဇူးပြု၍ အောက်ပါတို့မှ တစ်ခုခုလုပ်ပါ:\n• စစ်ဆေးလိုသော ဝဘ်ဆိုဒ် URL ကို ကူးထည့်ပါ\n• လုံခြုံရေးစစ်ဆေးရန် ဖိုင်တစ်ခုတင်ပါ\n• လုံခြုံရေးဆိုင်ရာ မေးခွန်းမေးပါ"
          : "🔍 Cyber Security Analysis\n\nPlease do one of the following:\n• Paste a website URL to check\n• Upload a file for security analysis\n• Ask a security-related question",
        type: MessageType.ANALYSIS,
        timestamp: Date.now(),
        analysisData: {
          summary: language === 'my' 
            ? "လုံခြုံရေး စစ်ဆေးမှု မုဒ် - URL သို့မဟုတ် ဖိုင်တင်ပါ" 
            : "Security Analysis Mode - Paste URL or upload file",
          riskLevel: "Safe",
          score: 0,
          findings: [],
          chartData: []
        }
      };

      const activeSessionIndex = sessions.findIndex(s => s.id === currentSessionId);
      if (activeSessionIndex !== -1) {
        const updatedSessions = [...sessions];
        updatedSessions[activeSessionIndex].messages.push(instructionMessage);
        updatedSessions[activeSessionIndex].lastUpdated = Date.now();
        setSessions(updatedSessions);
      }
    } else if (newMode === 'learning') {
      // Load lessons and progress when entering learning mode
      await loadLessons();
      await loadUserProgress();
      
      // Always show learning dashboard
      setShowLearningDashboard(true);
      
      const instructionMessage: Message = {
        id: Date.now().toString(),
        role: 'model',
        content: language === 'my'
          ? `📚 ဆိုက်ဘာလုံခြုံရေး သင်ခန်းစာများ\n\nကျေးဇူးပြု၍ အောက်ပါတို့မှ တစ်ခုခုလုပ်ပါ:\n• "Lesson 1" သို့မဟုတ် "သင်ခန်းစာ ၁" - သင်ခန်းစာ ၁ ကိုစတင်ရန်\n• "/progress" - သင့်တိုးတက်မှုကိုကြည့်ရန်\n• "/lessons" - သင်ခန်းစာစာရင်းကိုကြည့်ရန်\n• သင်ခန်းစာနံပါတ်တစ်ခုခုကို ရိုက်ထည့်ပါ (ဥပမာ: 1, 2, 3)`
          : `📚 Cybersecurity Lessons\n\nPlease do one of the following:\n• "Lesson 1" - Start lesson 1\n• "/progress" - View your progress\n• "/lessons" - View lesson list\n• Type a lesson number (e.g., 1, 2, 3) to start that lesson`,
        type: MessageType.TEXT,
        timestamp: Date.now()
      };

      const activeSessionIndex = sessions.findIndex(s => s.id === currentSessionId);
      if (activeSessionIndex !== -1) {
        const updatedSessions = [...sessions];
        updatedSessions[activeSessionIndex].messages.push(instructionMessage);
        updatedSessions[activeSessionIndex].lastUpdated = Date.now();
        setSessions(updatedSessions);
      }
    } else if (newMode === 'normal') {
      setShowLearningDashboard(false);
      const welcomeMessage: Message = {
        id: Date.now().toString(),
        role: 'model',
        content: language === 'my'
          ? "ဆိုက်ဘာလုံခြုံရေး အကြံပေးမှ ကြိုဆိုပါတယ်။ ဘယ်လိုကူညီပေးနိုင်မလဲ?"
          : "Welcome to Cyber Advisor! How can I help you with cybersecurity today?",
        type: MessageType.TEXT,
        timestamp: Date.now()
      };

      const activeSessionIndex = sessions.findIndex(s => s.id === currentSessionId);
      if (activeSessionIndex !== -1) {
        const updatedSessions = [...sessions];
        updatedSessions[activeSessionIndex].messages.push(welcomeMessage);
        updatedSessions[activeSessionIndex].lastUpdated = Date.now();
        setSessions(updatedSessions);
      }
    }
  };

  // Save message to backend
  const saveMessageToBackend = async (message: Message, sessionId: string, token: string) => {
    try {
      const response = await fetch(`${BACKEND_URL}/api/messages`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
        },
        body: JSON.stringify({
          sessionId,
          role: message.role,
          content: message.content,
          type: message.type,
          quizData: message.quizData,
          analysisData: message.analysisData,
          attachments: message.attachments || []
        }),
      });

      if (!response.ok) {
        console.error('Failed to save message to backend');
        return null;
      }

      const savedMessage = await response.json();
      return savedMessage;
    } catch (error) {
      console.error('Error saving message to backend:', error);
      return null;
    }
  };

  const handleSend = async (
    textOverride?: string,
    displayOverride?: string,
    modeOverride?: ChatMode
  ) => {
    const shouldUseLocalAI = useLocalAI || aiStatus === 'offline';

    const currentSession = sessions.find(s => s.id === currentSessionId);
    const isQuizActive =
      currentSession?.mode === 'quiz' &&
      currentSession?.quizActive &&
      !currentSession?.quizFinished;

    if (isQuizActive && !textOverride?.includes("Start Quiz")) return;

    let textToSend = textOverride || inputRef.current?.value || '';
    const messageDisplay = displayOverride || textToSend;
    const attachmentsToSend = textOverride ? [] : [...attachments];

    if (!textToSend.trim() || !currentSessionId || !user) return;

    const effectiveMode = modeOverride || chatMode;
    const sessionIndex = sessions.findIndex(s => s.id === currentSessionId);
    if (sessionIndex === -1) return;

    const token = localStorage.getItem('cyber_token');
    if (!token) {
      alert(language === 'my' ? 'အတည်ပြုချက် မရှိပါ။' : 'Not authenticated.');
      return;
    }

    // 1️⃣ Add user message
    const userMessage: Message = {
      id: Date.now().toString(),
      role: 'user',
      content: messageDisplay,
      type: MessageType.TEXT,
      timestamp: Date.now(),
      attachments: attachmentsToSend
    };

    // Save user message to backend
    const savedUserMessage = await saveMessageToBackend(userMessage, currentSessionId, token);
    if (savedUserMessage) {
      userMessage._id = savedUserMessage._id;
      userMessage.id = savedUserMessage._id;
    }

    const updatedSessions = [...sessions];
    updatedSessions[sessionIndex].messages.push(userMessage);
    setSessions(updatedSessions);

    if (inputRef.current) {
      inputRef.current.value = '';
      inputRef.current.style.height = 'auto';
    }
    setAttachments([]);
    setIsLoading(true);

    // 2️⃣ AI RESPONSE
    let response: {
      text: string;
      type: MessageType;
      analysisData?: any;
      quizData?: any;
    };

    try {
      if (shouldUseLocalAI && localModelStatus === 'available') {
        console.log('Using local Ollama AI - Sending FULL message:', textToSend);

        response = await sendMessageToOllama(
          updatedSessions[sessionIndex].messages.slice(0, -1),
          textToSend,
          userMessage.attachments || [],
          user.knowledgeLevel,
          language,
          effectiveMode,
          currentSessionId
        );

        // Burmese safety check
        if (language === 'my') {
          const hasBurmese = /[\u1000-\u109F]/.test(response.text);
          if (!hasBurmese) {
            // Use the correct function signature
            response.text = generateFallbackBurmeseResponse(textToSend, effectiveMode);
          }
        }
      } else {
        console.log('Using Gemini AI');

        response = await sendMessageToGemini(
          updatedSessions[sessionIndex].messages.slice(0, -1),
          textToSend,
          userMessage.attachments || [],
          user.knowledgeLevel,
          language,
          effectiveMode,
          currentSessionId
        );
      }

      // 3️⃣ SAFETY GUARD
      if (!response || typeof response.text !== 'string') {
        console.error('Invalid AI response structure:', response);
        throw new Error('AI returned invalid response structure');
      }

      const aiMessage: Message = {
        id: (Date.now() + 1).toString(),
        role: 'model',
        content: response.text,
        type: response.type || MessageType.TEXT,
        timestamp: Date.now(),
        analysisData: response.analysisData,
        quizData: response.quizData
      };

      // Save AI message to backend
      const savedAiMessage = await saveMessageToBackend(aiMessage, currentSessionId, token);
      if (savedAiMessage) {
        aiMessage._id = savedAiMessage._id;
        aiMessage.id = savedAiMessage._id;
      }

      updatedSessions[sessionIndex].messages.push(aiMessage);
      updatedSessions[sessionIndex].lastUpdated = Date.now();
      setSessions(updatedSessions);

      // Auto-set chat title if needed
      if (updatedSessions[sessionIndex].messages.length === 2) {
        await autoSetChatTitle(currentSessionId, messageDisplay, response.text);
      }

    } catch (error: any) {
      console.error('AI failed:', error);

      const fallbackMessage: Message = {
        id: (Date.now() + 1).toString(),
        role: 'model',
        content:
          language === 'my'
            ? 'တောင်းပန်ပါတယ်။ AI မတုံ့ပြန်နိုင်ပါ။ နောက်မှ ထပ်မံကြိုးစားပါ။'
            : 'Sorry, the AI is unavailable right now.',
        type: MessageType.TEXT,
        timestamp: Date.now()
      };

      // Save fallback message to backend
      const savedFallbackMessage = await saveMessageToBackend(fallbackMessage, currentSessionId, token);
      if (savedFallbackMessage) {
        fallbackMessage._id = savedFallbackMessage._id;
        fallbackMessage.id = savedFallbackMessage._id;
      }

      updatedSessions[sessionIndex].messages.push(fallbackMessage);
      setSessions(updatedSessions);
    } finally {
      setIsLoading(false);
      backupMessagesToLocalStorage(); // Backup after sending
    }
  };

  const toggleRecording = () => {
    if (isRecording) {
      setIsRecording(false);
      return;
    }

    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (SpeechRecognition) {
      setIsRecording(true);
      const recognition = new SpeechRecognition();
      recognition.lang = language === 'my' ? 'my-MM' : 'en-US';
      recognition.continuous = false;
      recognition.interimResults = false;

      recognition.onresult = (event: any) => {
        const text = event.results[0][0].transcript;
        if (inputRef.current) {
          inputRef.current.value = text;
          inputRef.current.dispatchEvent(new Event('input', { bubbles: true }));
        }
        setIsRecording(false);
      };
      
      recognition.onerror = () => setIsRecording(false);
      recognition.onend = () => setIsRecording(false);

      recognition.start();
    } else {
      alert(language === 'my' 
        ? "ဤဘရောက်ဇာတွင် အသံအသိအမှတ်ပြုမှု မပါရှိပါ။" 
        : "Speech recognition not supported in this browser.");
    }
  };

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      const reader = new FileReader();
      reader.onloadend = () => {
        const base64String = (reader.result as string).split(',')[1];
        setAttachments([...attachments, {
          name: file.name,
          mimeType: file.type,
          type: file.type.startsWith('image/') ? 'image' : 'file',
          data: base64String
        }]);
      };
      reader.readAsDataURL(file);
    }
  };

  if (!user) {
    return <Auth onLogin={handleLogin} />;
  }

  const isQuizActive = currentSession?.mode === 'quiz' && currentSession?.quizActive && !currentSession?.quizFinished;

  return (
    <div className="flex h-screen w-full bg-slate-100 dark:bg-black overflow-hidden">
      
      {/* Sidebar */}
      <div className="hidden md:flex w-64 flex-col h-full bg-white dark:bg-cyber-900 border-r border-slate-200 dark:border-cyber-700 shrink-0">
        <div className="p-4 border-b border-slate-100 dark:border-cyber-800">
          <button 
            onClick={createNewSession}
            className="w-full py-2 px-4 bg-cyber-500 hover:bg-cyber-600 text-white rounded-lg flex items-center justify-center gap-2 transition-colors shadow-sm"
          >
            <span className="material-icons text-sm">add</span> 
            {language === 'my' ? 'စကားပြောအသစ်' : 'New Chat'}
          </button>

          {/* AI Status Indicator */}
          <div className={`mt-3 flex items-center gap-2 px-2 py-1.5 rounded text-xs ${
            aiStatus === 'online' ? 'bg-green-100 dark:bg-green-900 text-green-800 dark:text-green-300' :
            aiStatus === 'offline' && localModelStatus === 'available' ? 'bg-yellow-100 dark:bg-yellow-900 text-yellow-800 dark:text-yellow-300' :
            'bg-red-100 dark:bg-red-900 text-red-800 dark:text-red-300'
          }`}>
            <span className={`material-icons text-xs ${
              aiStatus === 'online' ? 'text-green-600' :
              aiStatus === 'offline' && localModelStatus === 'available' ? 'text-yellow-600' :
              'text-red-600'
            }`}>
              {aiStatus === 'online' ? 'wifi' :
               aiStatus === 'offline' && localModelStatus === 'available' ? 'wifi_off' : 'error'}
            </span>
            <span>
              {aiStatus === 'online' ? (language === 'my' ? 'အွန်လိုင်း' : 'Online') :
               aiStatus === 'offline' && localModelStatus === 'available' ? (language === 'my' ? 'ဒေသတွင်း AI' : 'Local AI') :
               (language === 'my' ? 'အင်တာနက်မရှိ' : 'No Connection')}
            </span>
          </div>
          
          {/* Search Bar */}
          <div className="mt-3 relative">
            <input
              type="text"
              placeholder={language === 'my' ? 'ရှာဖွေရန်...' : 'Search chats...'}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-slate-100 dark:bg-cyber-800 text-slate-700 dark:text-slate-300 text-sm rounded-lg pl-9 pr-3 py-2 border border-slate-200 dark:border-cyber-700 focus:outline-none focus:ring-1 focus:ring-cyber-500"
            />
            <span className="absolute left-3 top-2.5 text-slate-400 material-icons text-sm">search</span>
            {searchQuery && (
              <button 
                onClick={() => setSearchQuery('')}
                className="absolute right-2 top-2.5 text-slate-400 hover:text-slate-600"
              >
                <span className="material-icons text-sm">close</span>
              </button>
            )}
          </div>
        </div>
        
        {/* Chat List */}
        <div className="flex-1 overflow-y-auto p-2 space-y-1 scrollbar-hide">
          {filteredSessions.map(session => (editingSessionId === session.id ? (
            <div key={session.id} className="p-3 rounded-lg bg-cyber-50 dark:bg-cyber-800">
              <input
                type="text"
                value={editingTitle}
                onChange={(e) => setEditingTitle(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') saveEditedSession();
                  if (e.key === 'Escape') {
                    setEditingSessionId(null);
                    setEditingTitle('');
                  }
                }}
                className="w-full bg-white dark:bg-cyber-700 text-slate-700 dark:text-slate-300 text-sm rounded px-3 py-2 border border-cyber-300 dark:border-cyber-600 focus:outline-none focus:ring-1 focus:ring-cyber-500"
                autoFocus
              />
              <div className="flex gap-2 mt-2">
                <button
                  onClick={saveEditedSession}
                  className="flex-1 py-1 px-3 bg-cyber-500 hover:bg-cyber-600 text-white text-xs rounded flex items-center justify-center gap-1"
                >
                  <span className="material-icons text-xs">check</span>
                  {language === 'my' ? 'သိမ်းမည်' : 'Save'}
                </button>
                <button
                  onClick={() => {
                    setEditingSessionId(null);
                    setEditingTitle('');
                  }}
                  className="flex-1 py-1 px-3 bg-slate-200 dark:bg-cyber-700 hover:bg-slate-300 dark:hover:bg-cyber-600 text-slate-700 dark:text-slate-300 text-xs rounded flex items-center justify-center gap-1"
                >
                  <span className="material-icons text-xs">close</span>
                  {language === 'my' ? 'မလုပ်တော့ပါ' : 'Cancel'}
                </button>
              </div>
            </div>
          ) : (
            <div key={session.id} className="group relative">
              <button
                onClick={() => {
                  setCurrentSessionId(session.id);
                  setChatMode(session.mode || 'normal');
                  
                  if (session.mode !== 'quiz') {
                    resetQuizState();
                  }
                }}
                className={`w-full text-left p-3 rounded-lg text-sm truncate transition-colors flex items-center gap-2 ${
                  currentSessionId === session.id 
                    ? 'bg-cyber-50 dark:bg-cyber-800 text-cyber-500 font-medium' 
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-cyber-800'
                }`}
              >
                <span className="material-icons text-xs opacity-50">
                  {session.mode === 'quiz' ? 'quiz' : 
                  session.mode === 'analysis' ? 'shield' : 
                  session.mode === 'learning' ? 'school' : 'chat_bubble_outline'}
                </span>
                <div className="flex-1 min-w-0 text-left">
                  <div className="truncate">{session.title}</div>
                  {session.messages.length > 0 && (
                    <div className="text-[10px] text-slate-400 dark:text-slate-500 truncate mt-0.5">
                      {new Date(session.lastUpdated).toLocaleDateString(language === 'my' ? 'my' : 'en-US', { 
                        month: 'short', 
                        day: 'numeric' 
                      })}
                      {session.messages.length > 0 && ` • ${session.messages.length} messages`}
                    </div>
                  )}
                </div>
              </button>
              
              {/* Edit/Delete Menu */}
              <div className="absolute right-2 top-1/2 transform -translate-y-1/2 opacity-0 group-hover:opacity-100 transition-opacity flex gap-1">
                {hasPermission('edit_chats') && (
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      handleEditSession(session.id);
                    }}
                    className="p-1.5 text-slate-500 hover:text-cyber-600 dark:text-slate-400 dark:hover:text-cyber-400 bg-white/80 dark:bg-cyber-800/80 rounded-md backdrop-blur-sm"
                    title={language === 'my' ? 'အမည်ပြောင်းရန်' : 'Rename'}
                  >
                    <span className="material-icons text-xs">edit</span>
                  </button>
                )}
                {hasPermission('delete_chats') && (
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      handleDeleteSession(session.id);
                    }}
                    className="p-1.5 text-slate-500 hover:text-red-600 dark:text-slate-400 dark:hover:text-red-400 bg-white/80 dark:bg-cyber-800/80 rounded-md backdrop-blur-sm"
                    title={language === 'my' ? 'ဖျက်ရန်' : 'Delete'}
                  >
                    <span className="material-icons text-xs">delete</span>
                  </button>
                )}
              </div>
            </div>
            )))}
          
          {filteredSessions.length === 0 && (
            <div className="text-center p-4 text-slate-400 dark:text-slate-500 text-sm">
              {searchQuery ? (
                language === 'my' ? 'စကားပြော မတွေ့ပါ' : 'No chats found'
              ) : (
                language === 'my' ? 'စကားပြောအသစ် စတင်ပါ' : 'Start a new conversation'
              )}
            </div>
          )}
        </div>
        
        {/* User Profile Section */}
        <div className="p-4 border-t border-slate-100 dark:border-cyber-800 mt-auto">
          <div className="flex items-center gap-3 mb-4">
            <div className="h-8 w-8 rounded-full bg-gradient-to-br from-cyber-400 to-cyber-600 flex items-center justify-center text-white font-bold shadow-sm">
              {user.name.charAt(0)}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-slate-900 dark:text-white truncate">{user.name}</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">{user.knowledgeLevel}</p>
            </div>
          </div>
          <button onClick={handleLogout} className="text-xs text-red-500 hover:text-red-600 flex items-center gap-1">
            <span className="material-icons text-sm">logout</span> 
            {language === 'my' ? 'ထွက်မည်' : 'Sign Out'}
          </button>
        </div>
      </div>

      {/* Main Chat Area */}
      <div className="flex-1 flex flex-col h-full relative min-w-0">
        <header className="h-16 shrink-0 bg-white dark:bg-cyber-900 border-b border-slate-200 dark:border-cyber-700 flex items-center justify-between px-4 lg:px-8 shadow-sm z-20">
          <div className="flex items-center gap-2 md:hidden">
            <button onClick={createNewSession} className="text-cyber-500 p-2">
              <span className="material-icons">add_circle</span>
            </button>
          </div>
          
          <div className="flex items-center gap-3">
            <div className="h-9 w-9">
              <svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" className="w-full h-full">
                <defs>
                  <linearGradient id="headerShieldGrad" x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
                    <stop offset="0%" stopColor="#ef4444" />
                    <stop offset="50%" stopColor="#a855f7" />
                    <stop offset="100%" stopColor="#3b82f6" />
                  </linearGradient>
                </defs>
                <circle cx="32" cy="32" r="30" fill="url(#headerShieldGrad)" />
                <g fill="white">
                  <rect x="31" y="14" width="2" height="8" rx="1" />
                  <circle cx="32" cy="12" r="3" />
                  <rect x="20" y="22" width="24" height="18" rx="5" />
                  <circle cx="27" cy="30" r="3" fill="#1e293b" />
                  <circle cx="37" cy="30" r="3" fill="#1e293b" />
                  <path d="M20 44C20 44 22 52 32 52C42 52 44 44 44 44H20Z" />
                </g>
              </svg>
            </div>
            <div className="flex flex-col">
              <h1 className="font-bold text-lg text-slate-800 dark:text-white hidden sm:block">
                {language === 'my' ? 'ဆိုက်ဘာ အကြံပေး' : 'Cyber Advisor'}
              </h1>
              <span className="text-[10px] text-cyber-500 font-semibold uppercase tracking-widest hidden sm:block">
                {isQuizActive ? (
                  language === 'my' ? 'ပဟေဠိ လုပ်နေဆဲ' : 'Quiz in Progress'
                ) : (
                  language === 'my' ? 
                  `မုဒ်: ${chatMode === 'normal' ? 'သာမန်' : 
                    chatMode === 'analysis' ? 'စစ်ဆေးခြင်း' : 
                    chatMode === 'learning' ? 'သင်ယူခြင်း' : 
                    'ပဟေဠိ'}` :
                  `Mode: ${chatMode}`
                )}
                {aiStatus === 'offline' && localModelStatus === 'available' && (
                  <span className="ml-2 text-yellow-500">(Local AI)</span>
                )}
              </span>
            </div>
          </div>
          
          <div className="flex items-center gap-3">
            <button 
              onClick={() => setShowPermissionSettings(true)}
              className="p-2 rounded-full hover:bg-slate-100 dark:hover:bg-cyber-800 text-slate-500 dark:text-slate-400 transition-colors"
              title={language === 'my' ? 'ခွင့်ပြုချက်များ' : 'Permissions'}
            >
              <span className="material-icons">security</span>
            </button>
            <button 
              onClick={() => setLanguage(l => l === 'en' ? 'my' : 'en')}
              className="px-3 py-1 rounded-full border border-slate-200 dark:border-cyber-600 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-cyber-800 transition-colors"
            >
              {language === 'en' ? '🇬🇧 EN' : '🇲🇲 MY'}
            </button>

            <button 
              onClick={() => setDarkMode(!darkMode)}
              className="p-2 rounded-full hover:bg-slate-100 dark:hover:bg-cyber-800 text-slate-500 dark:text-slate-400 transition-colors"
            >
              <span className="material-icons">{darkMode ? 'light_mode' : 'dark_mode'}</span>
            </button>
          </div>
        </header>

        {/* Messages Area */}
        <div className="flex-1 overflow-y-auto p-4 md:p-6 bg-slate-50 dark:bg-black scrollbar-hide">
          <div className="max-w-5xl mx-auto pb-4">
            {chatMode === 'learning' ? (
              <>
                {showLearningDashboard && !viewingLesson && !viewingQuiz ? (
                  <LearningDashboard
                    lessons={lessons}
                    userProgress={userProgress}
                    language={language}
                    onSelectLesson={handleViewLesson}
                    onTakeQuiz={handleViewQuiz}
                    onMarkComplete={() => {}}
                  />
                ) : viewingLesson ? (
                  <LessonView
                    lesson={viewingLesson}
                    language={language}
                    onTakeQuiz={() => handleViewQuiz(viewingLesson.id)}
                    onMarkComplete={() => {
                      console.log('Mark lesson as complete');
                      setViewingLesson(null);
                      setShowLearningDashboard(true);
                    }}
                    onBack={handleBackToDashboard}
                    isCompleted={viewingLesson.completed}
                  />
                ) : viewingQuiz ? (
                  <LessonQuizView
                    quiz={viewingQuiz}
                    language={language}
                    onSubmit={handleQuizSubmit}
                    onBack={handleBackToDashboard}
                    userAnswers={quizResults?.answers}
                    score={quizResults?.score}
                    isSubmitted={!!quizResults}
                  />
                ) : (
                  <div className="text-center py-12 text-slate-400">
                    {language === 'my' ? 'သင်ယူရေးဒိုင်ခွက်ကို စတင်နေပါသည်...' : 'Starting learning dashboard...'}
                  </div>
                )}
              </>
            ) : currentSession ? (
              currentSession.messages.map((msg, idx) => (
                <ChatMessage 
                  key={msg.id || msg._id || idx} 
                  message={msg}
                  userName={user.name} 
                  language={language}
                  isLast={idx === currentSession.messages.length - 1}
                  onExplainRequest={(prompt) => handleSend(prompt)}
                  onQuizAnswer={handleQuizAnswer}
                />
              ))
            ) : (
              <div className="flex items-center justify-center h-full text-slate-400">
                {language === 'my' ? 'စကားပြောအသစ် စတင်ပါ' : 'Start a new conversation'}
              </div>
            )}
            
            {isLoading && (
              <div className="flex justify-start mb-6 ml-12 md:ml-14">
                <div className="bg-white dark:bg-cyber-800 rounded-2xl px-4 py-3 shadow-sm flex items-center gap-2">
                  <div className="animate-bounce w-2 h-2 bg-cyber-500 rounded-full delay-0"></div>
                  <div className="animate-bounce w-2 h-2 bg-cyber-500 rounded-full delay-150"></div>
                  <div className="animate-bounce w-2 h-2 bg-cyber-500 rounded-full delay-300"></div>
                </div>
              </div>
            )}
            
            <div ref={messagesEndRef} />
          </div>
        </div>

        {/* Input Area */}
        <div className="shrink-0 p-4 bg-white dark:bg-cyber-900 border-t border-slate-200 dark:border-cyber-700 z-20">
          <div className="max-w-4xl mx-auto">
            <div className="flex flex-wrap gap-2 mb-3 justify-center sm:justify-start">
              {[
                { id: 'normal', icon: 'chat', label: language === 'my' ? 'သာမန်' : 'Normal' },
                { id: 'analysis', icon: 'shield', label: language === 'my' ? 'စစ်ဆေးမည်' : 'Check' },
                { id: 'learning', icon: 'school', label: language === 'my' ? 'သင်ယူမည်' : 'Learning' },
                { id: 'quiz', icon: 'quiz', label: language === 'my' ? 'ပဟေဠိ' : 'Quiz' },
              ].map((mode) => (
                <button
                  key={mode.id}
                  onClick={() => handleModeChange(mode.id as ChatMode)}
                  disabled={isQuizActive}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium transition-all border ${
                    chatMode === mode.id
                      ? 'bg-cyber-500 text-white border-cyber-500 shadow-md shadow-cyber-500/20'
                      : 'bg-slate-100 dark:bg-cyber-800 text-slate-600 dark:text-slate-400 border-transparent hover:border-cyber-500 disabled:opacity-50 disabled:cursor-not-allowed'
                  }`}
                >
                  <span className="material-icons text-[16px]">{mode.icon}</span>
                  {mode.label}
                </button>
              ))}
            </div>

            {attachments.length > 0 && (
              <div className="flex gap-2 mb-2 overflow-x-auto pb-2">
                {attachments.map((att, i) => (
                  <div key={i} className="relative bg-slate-100 dark:bg-cyber-800 rounded-lg p-2 flex items-center gap-2 min-w-fit border border-slate-200 dark:border-cyber-700">
                    <span className="material-icons text-sm text-cyber-500">
                      {att.type === 'image' ? 'image' : 'description'}
                    </span>
                    <span className="text-xs max-w-[100px] truncate dark:text-slate-300">{att.name}</span>
                    <button 
                      onClick={() => setAttachments(attachments.filter((_, idx) => idx !== i))}
                      className="hover:text-red-500"
                    >
                      <span className="material-icons text-sm">close</span>
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div className="relative flex items-center gap-2">
              <button 
                onClick={() => fileInputRef.current?.click()}
                className="p-3 rounded-full bg-slate-100 dark:bg-cyber-800 hover:bg-slate-200 dark:hover:bg-cyber-700 text-slate-500 dark:text-slate-400 transition-colors flex-shrink-0"
                title={language === 'my' ? 'ဖိုင်တွဲရန်' : 'Upload File/Image'}
                disabled={isQuizActive}
              >
                <span className="material-icons">attach_file</span>
              </button>
              <input 
                type="file" 
                ref={fileInputRef} 
                className="hidden" 
                onChange={handleFileSelect}
                accept=".jpg,.jpeg,.png,.pdf,.txt,.log"
              />
              
              <textarea
                ref={inputRef}
                rows={1}
                placeholder={
                  isQuizActive
                    ? (language === 'my' ? "ပဟေဠိရွေးချယ်မှုများမှ ရွေးပါ..." : "Select an option from the quiz...")
                    : chatMode === 'analysis'
                    ? (language === 'my' ? "URL/ဖိုင်တွဲ၍ စစ်ဆေးရန်..." : "Paste URL/Upload file to check...")
                    : chatMode === 'learning'
                    ? (language === 'my' ? "ဆိုက်ဘာလုံခြုံရေး သင်ယူရန်..." : "Learn about cybersecurity...")
                    : (language === 'my' ? "စာတိုပို့ရန်..." : "Type your message...")
                }
                disabled={isQuizActive}
                className="flex-1 bg-slate-100 dark:bg-cyber-800 border-none rounded-full px-4 sm:px-6 py-3 focus:ring-2 focus:ring-cyber-500 outline-none dark:text-white transition-shadow min-w-0 text-sm sm:text-base disabled:opacity-50 disabled:cursor-not-allowed resize-none"
                onKeyDown={(e) => {
                  if (!isQuizActive && e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    handleSend();
                  }
                }}
                style={{ minHeight: '44px', maxHeight: '120px' }}
              />

              <button 
                onClick={toggleRecording}
                disabled={isQuizActive}
                className={`p-3 rounded-full transition-all flex-shrink-0 ${
                  isRecording 
                    ? 'bg-red-500 text-white animate-pulse shadow-red-500/50 shadow-lg' 
                    : 'bg-slate-100 dark:bg-cyber-800 text-slate-500 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-cyber-700 disabled:opacity-50 disabled:cursor-not-allowed'
                }`}
                title={language === 'my' ? 'စကားပြောရန်' : 'Voice input'}
              >
                <span className="material-icons">{isRecording ? 'mic_off' : 'mic'}</span>
              </button>

              <button 
                onClick={() => handleSend()}
                disabled={
                  isQuizActive ||
                  (!inputRef.current?.value.trim() && attachments.length === 0)
                }
                className="p-3 rounded-full bg-cyber-500 text-white shadow-lg shadow-cyber-500/30 hover:bg-cyber-600 disabled:opacity-50 disabled:cursor-not-allowed transform transition active:scale-95 flex-shrink-0"
                title={language === 'my' ? 'ပို့မည်' : 'Send'}
              >
                <span className="material-icons">send</span>
              </button>
            </div>
            
            <p className="text-center text-[10px] text-slate-400 mt-2">
              {isQuizActive ? (
                language === 'my' 
                  ? `ပဟေဠိ: မေးခွန်း ${currentQuizIndex + 1}/${TOTAL_QUIZ_QUESTIONS}`
                  : `Quiz: Question ${currentQuizIndex + 1}/${TOTAL_QUIZ_QUESTIONS}`
              ) : chatMode === 'analysis' ? (
                language === 'my' ? 'လုံခြုံရေးစစ်ဆေးခြင်း မုဒ်' : 'Analysis Mode: Security Check'
              ) : chatMode === 'learning' ? (
                language === 'my' ? 'သင်ယူခြင်း မုဒ်' : 'Learning Mode: Cybersecurity Education'
              ) : (
                language === 'my' 
                  ? `ချိတ်ဆက်ထားသည်: ${user.name} (${user.knowledgeLevel}) - ${
                      aiStatus === 'online' ? 'အွန်လိုင်း AI' : 
                      aiStatus === 'offline' && localModelStatus === 'available' ? 'ဒေသတွင်း AI' : 
                      'အင်တာနက်မရှိ'
                    }`
                  : `Connected as ${user.name} (${user.knowledgeLevel}) - ${
                      aiStatus === 'online' ? 'Online AI' : 
                      aiStatus === 'offline' && localModelStatus === 'available' ? 'Local AI' : 
                      'No Internet'
                    }`
              )}
            </p>
            
            <PermissionDialog
              isOpen={showPermissionDialog}
              onClose={handleClosePermissions}
              onAccept={(selectedPermissions) => handleAcceptPermissions(selectedPermissions)}
              language={language}
            />
            
            {/* Confirmation Dialog */}
            {showConfirmDialog && confirmDialogConfig && (
              <ConfirmationDialog
                isOpen={showConfirmDialog}
                title={confirmDialogConfig.title}
                message={confirmDialogConfig.message}
                confirmText={confirmDialogConfig.confirmText}
                cancelText={confirmDialogConfig.type === 'delete' ? (language === 'my' ? 'မလုပ်တော့ပါ' : 'Cancel') : undefined}
                confirmColor={
                  confirmDialogConfig.type === 'delete' ? 'red' :
                  confirmDialogConfig.type === 'warning' ? 'yellow' :
                  confirmDialogConfig.type === 'info' ? 'green' : 'blue'
                }
                onConfirm={async () => {
                  try {
                    await confirmDialogConfig.onConfirm();
                    if (confirmDialogConfig.type !== 'info' && confirmDialogConfig.type !== 'warning') {
                      setShowConfirmDialog(false);
                      setConfirmDialogConfig(null);
                    }
                  } catch (error) {
                    console.error('Error in confirmation action:', error);
                  }
                }}
                onCancel={() => {
                  setShowConfirmDialog(false);
                  setConfirmDialogConfig(null);
                }}
              />
            )}
            
            {showPermissionSettings && (
              <PermissionSettings
                isOpen={showPermissionSettings}
                onClose={() => setShowPermissionSettings(false)}
                language={language}
                currentPermissions={permissions}
                onSavePermissions={handleSavePermissions}
              />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export default App;