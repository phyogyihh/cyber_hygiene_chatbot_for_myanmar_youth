import React, { useState, useEffect } from 'react';
import { Message, MessageType } from '../types';
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip, Legend } from 'recharts';
import ReactMarkdown from 'react-markdown';

interface ChatMessageProps {
  message: Message;
  userName?: string;
  language?: 'en' | 'my';
  onQuizAnswer?: (answer: string, isCorrect: boolean) => void;
  onExplainRequest?: (prompt: string) => void;
  isLast?: boolean;
}

const COLORS = ['#10b981', '#f59e0b', '#ef4444', '#3b82f6'];

// Bilingual translation dictionary
const i18n = {
  en: {
    threatAnalysis: "Threat Analysis",
    risk: "RISK",
    securityScore: "Security Score",
    detailedFindings: "Detailed Findings",
    explainSimply: "Explain Simply",
    detailedView: "Detailed View",
    copyReport: "Copy Analysis Report",
    reportHeader: "Cyber Advisor - Security Analysis Report",
    riskLevel: "Risk Level",
    score: "Score",
    findings: "Findings",
    breakdown: "Threat Breakdown",
    verified: "Verified by Cyber Advisor",
    quizQuestion: "Quiz Question",
    selectAnswer: "Select an answer",
    correct: "Correct!",
    incorrect: "Incorrect!",
    nextQuestion: "Next Question",
    finishQuiz: "Finish Quiz",
    copy: "Copy",
    you: "You",
    cyberAdvisor: "Cyber Advisor",
    answer: "Answer",
    explanation: "Explanation",
    loading: "Loading...",
    quizResults: "Quiz Results",
    yourScore: "Your Score",
    percentage: "Percentage",
    viewHistory: "View Quiz History",
    question: "Question",
    yourAnswer: "Your Answer",
    correctAnswer: "Correct Answer",
    viewDetails: "View Details",
    completed: "Completed",
    analysisInstructions: "Paste a URL or upload a file to check for security threats.",
    checkUrlFile: "Check URL or File"
  },
  my: {
    threatAnalysis: "ခြိမ်းခြောက်မှု ဆန်းစစ်ချက်",
    risk: "အန္တရာယ်",
    securityScore: "လုံခြုံရေး ရမှတ်",
    detailedFindings: "အသေးစိတ် တွေ့ရှိချက်များ",
    explainSimply: "ရိုးရိုးရှင်းရှင်း ရှင်းပြပါ",
    detailedView: "အသေးစိတ် ကြည့်ရန်",
    copyReport: "အစီရင်ခံစာ ကူးယူပါ",
    reportHeader: "Cyber Advisor - လုံခြုံရေး ဆန်းစစ်ချက် အစီရင်ခံစာ",
    riskLevel: "အန္တရာယ် အဆင့်",
    score: "ရမှတ်",
    findings: "တွေ့ရှိချက်များ",
    breakdown: "ခြိမ်းခြောက်မှု အသေးစိတ်",
    verified: "Cyber Advisor မှ စစ်ဆေးအတည်ပြုသည်",
    quizQuestion: "ပဟေဠိမေးခွန်း",
    selectAnswer: "အဖြေတစ်ခု ရွေးပါ",
    correct: "မှန်ကန်ပါသည်!",
    incorrect: "မမှန်ကန်ပါ!",
    nextQuestion: "နောက်မေးခွန်း",
    finishQuiz: "ပဟေဠိပြီးမည်",
    copy: "ကူးယူမည်",
    you: "သင်ဖြစ်ပါသည်",
    cyberAdvisor: "ဆိုက်ဘာအကြံပေး",
    answer: "အဖြေ",
    explanation: "ရှင်းလင်းချက်",
    loading: "တင်နေသည်...",
    quizResults: "ပဟေဠိ ရလဒ်များ",
    yourScore: "သင့်ရမှတ်",
    percentage: "ရာခိုင်နှုန်း",
    viewHistory: "ပဟေဠိ မှတ်တမ်း ကြည့်ရန်",
    question: "မေးခွန်း",
    yourAnswer: "သင့်အဖြေ",
    correctAnswer: "မှန်ကန်သော အဖြေ",
    viewDetails: "အသေးစိတ် ကြည့်ရန်",
    completed: "ပြီးဆုံး",
    analysisInstructions: "လုံခြုံရေး အန္တရာယ်များ စစ်ဆေးရန် URL တစ်ခု သို့မဟုတ် ဖိုင်တစ်ခု တင်ပြပါ။",
    checkUrlFile: "URL သို့မဟုတ် ဖိုင်ကို စစ်ဆေးရန်"
  }
};

// Key for localStorage
const STORAGE_KEY = 'cyber_advisor_quiz_progress';
const QUIZ_SESSION_KEY = 'cyber_advisor_active_quiz';
const CHAT_STORAGE_KEY = 'cyber_advisor_chat_messages';
const SESSION_STORAGE_KEY = 'cyber_advisor_active_session';

// Interface for storing quiz progress
interface QuizProgress {
  [messageId: string]: {
    selectedIndex: number;
    isSubmitted: boolean;
    timestamp: number;
    sessionId: string;
    language: 'en' | 'my';
    questionText: string;
    isCorrect?: boolean;
  };
}

// Interface for storing active quiz session
interface ActiveQuizSession {
  [sessionId: string]: {
    currentQuestion: number;
    totalQuestions: number;
    score: number;
    finished: boolean;
    timestamp: number;
  };
}

// Helper functions for localStorage management
const loadQuizProgress = (): QuizProgress => {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    return stored ? JSON.parse(stored) : {};
  } catch (error) {
    console.error('Error loading quiz progress from localStorage:', error);
    return {};
  }
};

const loadActiveQuizSession = (): ActiveQuizSession => {
  try {
    const stored = localStorage.getItem(QUIZ_SESSION_KEY);
    return stored ? JSON.parse(stored) : {};
  } catch (error) {
    console.error('Error loading active quiz session from localStorage:', error);
    return {};
  }
};

const saveQuizProgress = (
  messageId: string, 
  selectedIndex: number, 
  isSubmitted: boolean, 
  sessionId: string, 
  questionText: string,
  isCorrect?: boolean
) => {
  try {
    const progress = loadQuizProgress();
    progress[messageId] = {
      selectedIndex,
      isSubmitted,
      timestamp: Date.now(),
      sessionId,
      language: localStorage.getItem('cyber_advisor_language') as 'en' | 'my' || 'en',
      questionText,
      isCorrect
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch (error) {
    console.error('Error saving quiz progress to localStorage:', error);
  }
};

const saveActiveQuizSession = (
  sessionId: string,
  currentQuestion: number,
  totalQuestions: number,
  score: number,
  finished: boolean
) => {
  try {
    const activeSessions = loadActiveQuizSession();
    activeSessions[sessionId] = {
      currentQuestion,
      totalQuestions,
      score,
      finished,
      timestamp: Date.now()
    };
    localStorage.setItem(QUIZ_SESSION_KEY, JSON.stringify(activeSessions));
  } catch (error) {
    console.error('Error saving active quiz session to localStorage:', error);
  }
};

const clearQuizProgressForMessage = (messageId: string) => {
  try {
    const progress = loadQuizProgress();
    delete progress[messageId];
    localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch (error) {
    console.error('Error clearing quiz progress from localStorage:', error);
  }
};

// Persist chat messages to localStorage
const persistChatMessage = (message: Message) => {
  try {
    // Get existing messages
    const stored = localStorage.getItem(CHAT_STORAGE_KEY);
    const messages = stored ? JSON.parse(stored) : [];
    
    // Check if this message already exists (by content and timestamp)
    const messageExists = messages.some((msg: Message) => {
      // For quiz messages, also check question text
      if (message.quizData && msg.quizData) {
        return msg.quizData.question === message.quizData.question && 
               msg.timestamp === message.timestamp;
      }
      // For regular messages
      return msg.content === message.content && 
             Math.abs(msg.timestamp - message.timestamp) < 1000; // Within 1 second
    });
    
    if (!messageExists) {
      // Prepare message for storage
      const messageToStore = {
        id: message.id || `msg_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
        role: message.role,
        content: message.content,
        type: message.type,
        quizData: message.quizData ? {
          ...message.quizData,
          // Store only essential data, no circular references
          _id: message.quizData._id,
          question: message.quizData.question,
          options: message.quizData.options,
          correctAnswerIndex: message.quizData.correctAnswerIndex,
          userSelectedIndex: message.quizData.userSelectedIndex,
          explanation: message.quizData.explanation,
          sessionId: message.quizData.sessionId
        } : undefined,
        analysisData: message.analysisData,
        attachments: message.attachments ? message.attachments.map(att => ({
          name: att.name,
          type: att.type,
          mimeType: att.mimeType,
          // Don't store actual data for large files
          data: att.data && att.data.length < 10000 ? att.data : '[TRUNCATED_DATA]'
        })) : undefined,
        timestamp: message.timestamp
      };
      
      messages.push(messageToStore);
      
      // Keep only the last 100 messages
      const recentMessages = messages.slice(-100);
      
      localStorage.setItem(CHAT_STORAGE_KEY, JSON.stringify(recentMessages));
      
      // Also save language preference
      const lang = localStorage.getItem('cyber_advisor_language') as 'en' | 'my' || 'en';
      localStorage.setItem('cyber_advisor_language', lang);
    }
  } catch (error) {
    console.error('Error persisting chat message:', error);
  }
};

// Load persisted chat messages
export const loadPersistedMessages = (): Message[] => {
  try {
    const stored = localStorage.getItem(CHAT_STORAGE_KEY);
    if (!stored) return [];
    
    const messages = JSON.parse(stored);
    
    // Transform stored messages back to Message format
    return messages.map((msg: any) => ({
      id: msg.id,
      role: msg.role,
      content: msg.content,
      type: msg.type,
      quizData: msg.quizData,
      analysisData: msg.analysisData,
      attachments: msg.attachments,
      timestamp: msg.timestamp
    } as Message));
  } catch (error) {
    console.error('Error loading persisted messages:', error);
    return [];
  }
};

// Session management
export const saveSessionData = (sessionId: string, data: any) => {
  try {
    const stored = localStorage.getItem(SESSION_STORAGE_KEY);
    const sessions = stored ? JSON.parse(stored) : {};
    sessions[sessionId] = {
      ...data,
      lastUpdated: Date.now()
    };
    localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(sessions));
  } catch (error) {
    console.error('Error saving session data:', error);
  }
};

export const loadSessionData = (sessionId: string) => {
  try {
    const stored = localStorage.getItem(SESSION_STORAGE_KEY);
    const sessions = stored ? JSON.parse(stored) : {};
    return sessions[sessionId] || null;
  } catch (error) {
    console.error('Error loading session data:', error);
    return null;
  }
};

// Cleanup old data
const cleanupOldData = () => {
  try {
    const now = Date.now();
    const oneMonthAgo = now - (30 * 24 * 60 * 60 * 1000);
    const oneWeekAgo = now - (7 * 24 * 60 * 60 * 1000);
    
    // Clean old quiz progress
    const progress = loadQuizProgress();
    let needsUpdate = false;
    Object.keys(progress).forEach(key => {
      if (progress[key].timestamp < oneMonthAgo) {
        delete progress[key];
        needsUpdate = true;
      }
    });
    if (needsUpdate) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
    }
    
    // Clean old sessions
    const stored = localStorage.getItem(SESSION_STORAGE_KEY);
    if (stored) {
      const sessions = JSON.parse(stored);
      let updated = false;
      Object.keys(sessions).forEach(sessionId => {
        if (sessions[sessionId].lastUpdated < oneWeekAgo) {
          delete sessions[sessionId];
          updated = true;
        }
      });
      if (updated) {
        localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(sessions));
      }
    }
    
    // Clean old chat messages (keep only last 200)
    const chatStored = localStorage.getItem(CHAT_STORAGE_KEY);
    if (chatStored) {
      const messages = JSON.parse(chatStored);
      if (messages.length > 200) {
        localStorage.setItem(CHAT_STORAGE_KEY, JSON.stringify(messages.slice(-200)));
      }
    }
  } catch (error) {
    console.error('Error cleaning up old data:', error);
  }
};

export const ChatMessage: React.FC<ChatMessageProps> = ({ 
  message, 
  userName, 
  language = 'en', 
  onQuizAnswer, 
  onExplainRequest, 
  isLast 
}) => {
  const isUser = message.role === 'user';
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [quizSubmitted, setQuizSubmitted] = useState(false);
  const [expandedQuestion, setExpandedQuestion] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isCorrect, setIsCorrect] = useState<boolean | null>(null);
  const t = i18n[language];

  // Clean up old data on component mount
  useEffect(() => {
    cleanupOldData();
  }, []);

  // Persist AI messages to localStorage
  useEffect(() => {
    if (message.role === 'model' && message.id) {
      persistChatMessage(message);
      
      // Also save language preference
      localStorage.setItem('cyber_advisor_language', language);
    }
  }, [message, language]);

  // Load quiz state from localStorage when message changes
  useEffect(() => {
    if (message.role === 'model' && message.quizData && message.id) {
      const progress = loadQuizProgress();
      const savedProgress = progress[message.id];
      
      const hasLocalStorageProgress = savedProgress !== undefined;
      const languageMatches = savedProgress?.language === language;
      const hasServerSelection = message.quizData.userSelectedIndex !== undefined;
      
      // PRIORITIZE LOCALSTORAGE FIRST if it exists and language matches
      if (hasLocalStorageProgress && languageMatches) {
        setSelectedOption(savedProgress.selectedIndex);
        setQuizSubmitted(savedProgress.isSubmitted);
        setIsCorrect(savedProgress.isCorrect || null);
        
        // Only sync with server data if localStorage shows not submitted but server says submitted
        if (hasServerSelection && savedProgress.isSubmitted === false) {
          // If server says it's submitted but localStorage doesn't, update localStorage
          saveQuizProgress(
            message.id, 
            message.quizData.userSelectedIndex, 
            true,
            message.quizData.sessionId || '',
            message.quizData.question || '',
            message.quizData.userSelectedIndex === message.quizData.correctAnswerIndex
          );
          setSelectedOption(message.quizData.userSelectedIndex);
          setQuizSubmitted(true);
          setIsCorrect(message.quizData.userSelectedIndex === message.quizData.correctAnswerIndex);
        }
      } 
      // Only use server data if no localStorage exists
      else if (hasServerSelection) {
        setSelectedOption(message.quizData.userSelectedIndex);
        setQuizSubmitted(true);
        setIsCorrect(message.quizData.userSelectedIndex === message.quizData.correctAnswerIndex);
        
        // Save to localStorage for future reference
        if (message.quizData.userSelectedIndex !== null) {
          saveQuizProgress(
            message.id, 
            message.quizData.userSelectedIndex, 
            true,
            message.quizData.sessionId || '',
            message.quizData.question || '',
            message.quizData.userSelectedIndex === message.quizData.correctAnswerIndex
          );
        }
      } 
      // New question with no saved state
      else {
        setSelectedOption(null);
        setQuizSubmitted(false);
        setIsCorrect(null);
      }
    }
  }, [message.id, message.quizData, message.role, language]);

  // Additional useEffect to handle quiz result messages
  useEffect(() => {
    if (message.role === 'model' && message.quizData) {
      if (message.type === MessageType.QUIZ_RESULT) {
        // This is a quiz result message, mark as submitted
        setQuizSubmitted(true);
        
        // Clear active quiz session when quiz is completed
        const sessionId = message.quizData.sessionId;
        if (sessionId) {
          const activeSessions = loadActiveQuizSession();
          delete activeSessions[sessionId];
          localStorage.setItem(QUIZ_SESSION_KEY, JSON.stringify(activeSessions));
        }
        
        // Save quiz result to localStorage
        if (message.id) {
          saveQuizProgress(
            message.id,
            -1, // Special index for quiz results
            true,
            sessionId || '',
            'Quiz Result',
            true
          );
        }
      } else if (message.type === MessageType.QUIZ) {
        // Check if this is a completed question or new question
        const hasUserSelectedIndex = message.quizData.userSelectedIndex !== undefined;
        
        if (hasUserSelectedIndex) {
          // This is a completed question, show answers
          setQuizSubmitted(true);
          setSelectedOption(message.quizData.userSelectedIndex);
          setIsCorrect(message.quizData.userSelectedIndex === message.quizData.correctAnswerIndex);
        }
      }
    }
  }, [message.id, message.role, message.type, message.quizData, language]);

  const copyToClipboard = () => {
    navigator.clipboard.writeText(message.content);
  };

  const handleCopyReport = () => {
    if (!message.analysisData) return;
    const riskLevel = message.analysisData.riskLevel || 'Unknown';
    const score = message.analysisData.score || 0;
    const findings = message.analysisData.findings || [];
    const chartData = message.analysisData.chartData || [];
    
    const report = `${t.reportHeader}
----------------------------------------
${t.riskLevel}: ${riskLevel.toUpperCase()}
${t.securityScore}: ${score}/100

${t.findings}:
${findings.map((f: any) => `- [${f.category}] ${f.details}`).join('\n')}

${t.breakdown}:
${chartData.map((c: any) => `- ${c.name}: ${c.value}`).join('\n')}

${t.verified}`;

    navigator.clipboard.writeText(report);
  };

  const handleQuizSubmit = (index: number) => {
    if (quizSubmitted || !message.quizData || !onQuizAnswer || isSubmitting || !message.id) return;
    
    setIsSubmitting(true);
    
    // Calculate correctness
    const currentIsCorrect = index === message.quizData.correctAnswerIndex;
    
    // IMMEDIATELY update local state
    setSelectedOption(index);
    setQuizSubmitted(true);
    setIsCorrect(currentIsCorrect);
    
    // IMMEDIATELY save to localStorage
    const sessionId = message.quizData.sessionId || '';
    const questionText = message.quizData.question || '';
    saveQuizProgress(message.id, index, true, sessionId, questionText, currentIsCorrect);
    
    // Update active quiz session state
    const activeSessions = loadActiveQuizSession();
    const currentSession = activeSessions[sessionId];
    if (currentSession) {
      // Update score if correct
      const newScore = currentIsCorrect ? (currentSession.score || 0) + 1 : (currentSession.score || 0);
      saveActiveQuizSession(
        sessionId,
        currentSession.currentQuestion + 1,
        currentSession.totalQuestions,
        newScore,
        currentSession.finished
      );
    } else if (sessionId) {
      // Create new session if doesn't exist
      saveActiveQuizSession(sessionId, 1, 10, currentIsCorrect ? 1 : 0, false);
    }
    
    // Save session data
    saveSessionData(sessionId, {
      lastQuestionId: message.id,
      lastQuestionText: questionText,
      lastAnswer: message.quizData.options![index],
      isCorrect: currentIsCorrect,
      timestamp: Date.now()
    });
    
    // Submit to parent component/backend if this is the last message
    setTimeout(() => {
      if (isLast && onQuizAnswer) {
        onQuizAnswer(message.quizData.options![index], currentIsCorrect);
      }
      setIsSubmitting(false);
    }, 100); // Small delay to ensure state is saved
  };

  // Reset quiz answer for current question only
  const handleResetQuiz = () => {
    if (!message.id || !message.quizData) return;
    
    setSelectedOption(null);
    setQuizSubmitted(false);
    setIsCorrect(null);
    
    // Only clear this specific question, not the entire session
    clearQuizProgressForMessage(message.id);
    
    // Update active quiz session to remove this question's score
    const sessionId = message.quizData.sessionId;
    if (sessionId && isCorrect !== null) {
      const activeSessions = loadActiveQuizSession();
      const currentSession = activeSessions[sessionId];
      if (currentSession && isCorrect) {
        // Decrement score if this question was previously correct
        saveActiveQuizSession(
          sessionId,
          currentSession.currentQuestion,
          currentSession.totalQuestions,
          Math.max(0, currentSession.score - 1),
          currentSession.finished
        );
      }
    }
  };

  // Calculate dynamic height based on content
  const calculateQuizHeight = () => {
    if (!message.quizData) return 'min-h-[500px]';
    
    const question = message.quizData.question || '';
    const options = message.quizData.options || [];
    
    const questionLength = question.length;
    const maxOptionLength = Math.max(...options.map(opt => (opt || '').length));
    
    if (questionLength < 50 && maxOptionLength < 30) {
      return 'min-h-[450px]';
    } else if (questionLength < 100 && maxOptionLength < 60) {
      return 'min-h-[500px]';
    } else {
      return 'min-h-[550px]';
    }
  };

  const quizHeightClass = calculateQuizHeight();

  // Render Quiz Results (when quiz is completed)
  const renderQuizResults = () => {
    if (message.type === MessageType.QUIZ_RESULT && message.quizData) {
      const { score = 0, total = 0, percentage = 0, feedback = '' } = message.quizData;
      
      return (
        <div className="w-full max-w-2xl mx-auto">
          <div className="bg-gradient-to-r from-emerald-500 to-green-600 rounded-2xl shadow-lg overflow-hidden border border-emerald-200 dark:border-emerald-700">
            <div className="p-6 md:p-8 text-white relative overflow-hidden">
              <div className="absolute top-0 right-0 opacity-10 transform translate-x-4 -translate-y-4">
                <span className="material-icons text-9xl">emoji_events</span>
              </div>
              <div className="relative z-10">
                <span className="inline-block py-1.5 px-3 rounded-full bg-white/20 backdrop-blur-sm text-xs font-bold tracking-wide mb-4 border border-white/10">
                  {t.quizResults}
                </span>
                <div className="flex flex-col md:flex-row items-center justify-between mb-6">
                  <div className="mb-6 md:mb-0 md:mr-6">
                    <h3 className="text-2xl md:text-3xl font-bold mb-4">{t.yourScore}</h3>
                    <div className="flex items-baseline mb-4">
                      <span className="text-5xl md:text-6xl font-bold">{score}</span>
                      <span className="text-xl opacity-90 ml-2">/ {total}</span>
                    </div>
                    <div className="mb-4">
                      <div className="w-full bg-white/30 rounded-full h-2.5">
                        <div 
                          className="bg-white h-2.5 rounded-full" 
                          style={{ width: `${percentage}%` }}
                        ></div>
                      </div>
                      <p className="text-sm mt-1 opacity-90">{percentage}% {t.percentage}</p>
                    </div>
                    <div className="flex items-center text-sm opacity-90">
                      <span className="material-icons mr-2 text-emerald-300">schedule</span>
                      <span>{t.completed}: {new Date(message.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                    </div>
                  </div>
                  <div className="text-center md:text-right">
                    <div className="w-24 h-24 md:w-32 md:h-32 rounded-full bg-white/10 flex items-center justify-center backdrop-blur-sm border border-white/20">
                      <span className="material-icons text-5xl md:text-6xl text-emerald-300">check_circle</span>
                    </div>
                  </div>
                </div>
                
                <div className="bg-white/10 rounded-xl p-4 md:p-6 backdrop-blur-sm">
                  <div className="flex items-start gap-4">
                    <span className="material-icons text-emerald-300 text-2xl mt-1">lightbulb</span>
                    <div className="flex-1">
                      <h4 className="font-bold text-base mb-2">{language === 'my' ? 'အကြံပြုချက်' : 'Feedback'}</h4>
                      <p className="text-sm md:text-base leading-relaxed opacity-95">{feedback || message.content}</p>
                    </div>
                  </div>
                </div>
                
                {/* Clear All Quiz Progress Button - OPTIONAL */}
                <div className="mt-6 flex justify-center">
                  <button
                    onClick={() => {
                      if (window.confirm(language === 'my' 
                        ? 'ပဟေဠိမှတ်တမ်းအားလုံးကို ဖျက်မှာ သေချာပါသလား? ဤလုပ်ဆောင်ချက်ကို ပြန်လည်ပြင်ဆင်၍မရပါ။'
                        : 'Are you sure you want to delete all quiz history? This action cannot be undone.')) {
                        localStorage.removeItem(STORAGE_KEY);
                        localStorage.removeItem(QUIZ_SESSION_KEY);
                        localStorage.removeItem(CHAT_STORAGE_KEY);
                        localStorage.removeItem(SESSION_STORAGE_KEY);
                        window.location.reload();
                      }
                    }}
                    className="py-2 px-4 bg-white/20 hover:bg-white/30 text-white text-sm font-medium rounded-lg transition-colors flex items-center gap-2"
                  >
                    <span className="material-icons text-sm">delete</span>
                    {language === 'my' ? 'ပဟေဠိ မှတ်တမ်းအားလုံး ဖျက်ရန်' : 'Clear All Quiz History'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      );
    }
    return null;
  };
  
  // Render Content based on Type
  const renderContent = () => {
    // Quiz Results UI
    if (message.type === MessageType.QUIZ_RESULT) {
      return renderQuizResults();
    }

    // Quiz UI
    if ((message.type === MessageType.QUIZ) && message.quizData) {
      const { question, options, correctAnswerIndex, explanation, userSelectedIndex } = message.quizData;
      
      // Determine which selected option to use
      const effectiveSelectedOption = selectedOption !== null ? selectedOption : 
        (userSelectedIndex !== undefined ? userSelectedIndex : null);
      
      // Calculate correctness based on current state
      const effectiveIsCorrect = effectiveSelectedOption !== null ? 
        effectiveSelectedOption === correctAnswerIndex : false;

      let displayContent = message.content;
      displayContent = displayContent
        .replace(/```json[\s\S]*?```/g, '')
        .replace(/```[\s\S]*?```/g, '')
        .trim();
      
      const jsonRegex = /[\s\S]*(\{[\s\S]*"question"[\s\S]*\})[\s\S]*/;
      if (jsonRegex.test(displayContent)) {
        displayContent = displayContent.replace(jsonRegex, '').trim();
      }

      const hasFeedback = displayContent && displayContent.trim() !== "" && 
        !displayContent.includes("Quiz started") && 
        !displayContent.includes("ပဟေဠိ စတင်ပါပြီ");

      return (
        <div className="flex flex-col items-center w-full max-w-2xl mx-auto">
          {hasFeedback && (
            <div className="w-full mb-4 p-4 bg-white/80 dark:bg-black/30 rounded-xl text-slate-700 dark:text-slate-300 text-sm border border-slate-200 dark:border-cyber-700 shadow-sm">
              <ReactMarkdown>{displayContent}</ReactMarkdown>
            </div>
          )}

          <div className={`w-full bg-white dark:bg-cyber-800 rounded-2xl shadow-xl overflow-hidden border border-slate-200 dark:border-cyber-700 ${quizHeightClass} flex flex-col`}>
            <div className="bg-gradient-to-r from-cyber-500 to-blue-600 p-5 md:p-6 text-white relative overflow-hidden flex-shrink-0">
              <div className="absolute top-0 right-0 opacity-10 transform translate-x-4 -translate-y-4">
                <span className="material-icons text-9xl">quiz</span>
              </div>
              <div className="relative z-10">
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center gap-2">
                    <span className="inline-block py-1.5 px-3 rounded-full bg-white/20 backdrop-blur-sm text-xs font-bold tracking-wide border border-white/10">
                      {t.quizQuestion}
                    </span>
                    {/* Reset button for current question - only show if submitted */}
                    {(quizSubmitted || effectiveSelectedOption !== null) && message.id && (
                      <button
                        onClick={handleResetQuiz}
                        className="p-1.5 bg-white/20 rounded-full hover:bg-white/30 transition-colors text-xs"
                        title={language === 'my' ? 'ပဟေဠိဖြေရန် ပြန်စရန်' : 'Reset this question'}
                      >
                        <span className="material-icons text-sm">replay</span>
                      </button>
                    )}
                  </div>
                  {question && question.length > 100 && (
                    <button
                      onClick={() => setExpandedQuestion(!expandedQuestion)}
                      className="p-1.5 bg-white/20 rounded-full hover:bg-white/30 transition-colors"
                      title={expandedQuestion ? 'Show less' : 'Show more'}
                    >
                      <span className="material-icons text-sm">
                        {expandedQuestion ? 'expand_less' : 'expand_more'}
                      </span>
                    </button>
                  )}
                </div>
                <h3 
                  className={`font-bold leading-tight mb-2 ${
                    expandedQuestion ? 'text-lg md:text-xl' : 'text-base md:text-lg'
                  } ${question && question.length < 50 ? 'text-center' : ''}`}
                >
                  {question}
                </h3>
                <p className="text-sm opacity-90">{t.selectAnswer}</p>
              </div>
            </div>

            <div className="p-4 md:p-6 space-y-3 md:space-y-4 flex-1 overflow-y-auto">
              {options && options.map((option, idx) => {
                let containerClass = "relative group w-full text-left p-4 md:p-5 rounded-xl border-2 transition-all duration-200 flex items-center gap-4 min-h-[70px] ";
                let icon = <span className="material-icons text-slate-400 text-xl group-hover:text-cyber-500 transition-colors">radio_button_unchecked</span>;
                
                if (quizSubmitted || effectiveSelectedOption !== null) {
                  if (idx === correctAnswerIndex) {
                    containerClass += "border-green-500 bg-green-50 dark:bg-green-900/20 shadow-sm ";
                    icon = <span className="material-icons text-green-500 text-xl">check_circle</span>;
                  } else if (idx === effectiveSelectedOption) {
                    containerClass += "border-red-500 bg-red-50 dark:bg-red-900/20 shadow-sm ";
                    icon = <span className="material-icons text-red-500 text-xl">cancel</span>;
                  } else {
                    containerClass += "border-slate-100 dark:border-cyber-700 opacity-50 ";
                    icon = <span className="material-icons text-slate-300 text-xl">radio_button_unchecked</span>;
                  }
                } else {
                  containerClass += "border-slate-100 dark:border-cyber-700 hover:border-cyber-500 hover:bg-cyber-50 dark:hover:bg-cyber-900 shadow-sm hover:shadow-md transform hover:-translate-y-0.5 cursor-pointer active:scale-95 active:duration-100";
                }

                return (
                  <button
                    key={idx}
                    disabled={quizSubmitted || effectiveSelectedOption !== null || isSubmitting}
                    onClick={() => handleQuizSubmit(idx)}
                    className={containerClass}
                  >
                    <div className="flex-shrink-0 flex items-center">
                      {icon}
                    </div>
                    <span className={`font-medium text-sm md:text-base flex-1 text-left leading-relaxed ${
                      (quizSubmitted || effectiveSelectedOption !== null) && idx === correctAnswerIndex ? 'text-green-700 dark:text-green-400' :
                      (quizSubmitted || effectiveSelectedOption !== null) && idx === effectiveSelectedOption ? 'text-red-700 dark:text-red-400' :
                      'text-slate-700 dark:text-slate-200'
                    }`}>
                      {option}
                    </span>
                    {(quizSubmitted || effectiveSelectedOption !== null) && idx === correctAnswerIndex && (
                      <span className="ml-2 px-2 py-0.5 bg-green-100 dark:bg-green-900 text-green-700 dark:text-green-400 text-xs font-bold rounded-full">
                        {t.correctAnswer}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {(quizSubmitted || effectiveSelectedOption !== null) && (
              <div className={`p-4 md:p-6 border-t border-slate-100 dark:border-cyber-700 flex-shrink-0 ${
                effectiveIsCorrect ? 'bg-green-50/80 dark:bg-green-900/30' : 'bg-red-50/80 dark:bg-red-900/30'
              }`}>
                <div className="flex gap-4">
                  <span className={`material-icons text-2xl md:text-3xl mt-0.5 ${effectiveIsCorrect ? 'text-green-500' : 'text-red-500'}`}>
                    {effectiveIsCorrect ? 'emoji_events' : 'info'}
                  </span>
                  <div className="flex-1">
                    <h4 className={`font-bold text-base md:text-lg mb-2 ${effectiveIsCorrect ? 'text-green-700 dark:text-green-400' : 'text-red-700 dark:text-red-400'}`}>
                      {effectiveIsCorrect ? t.correct : t.incorrect}
                    </h4>
                    <div className="mb-3">
                      <div className="flex items-center gap-2 mb-1">
                        <span className="text-xs font-medium text-slate-500">{t.correctAnswer}:</span>
                        <span className="text-sm font-medium bg-white dark:bg-cyber-900 py-1 px-3 rounded-lg shadow-sm">
                          {options && options[correctAnswerIndex!]}
                        </span>
                      </div>
                      {effectiveSelectedOption !== null && effectiveSelectedOption !== correctAnswerIndex && (
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-medium text-slate-500">{t.yourAnswer}:</span>
                          <span className="text-sm font-medium bg-red-50 dark:bg-red-900/50 text-red-600 dark:text-red-400 py-1 px-3 rounded-lg shadow-sm">
                            {options && options[effectiveSelectedOption]}
                          </span>
                        </div>
                      )}
                    </div>
                    <div className="flex items-start gap-2">
                      <span className="text-xs font-medium text-slate-500 mt-0.5">{t.explanation}:</span>
                      <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed flex-1">
                        {explanation}
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      );
    }
    
    // Analysis UI - ONLY render this if message type is ANALYSIS and has analysisData
    if (message.type === MessageType.ANALYSIS && message.analysisData) {
      const analysisData = message.analysisData || {};
      const riskLevel = message.analysisData.riskLevel || 'Unknown';
      const score = message.analysisData.score ?? 0;
      const findings = message.analysisData.findings || [];
      const chartData = message.analysisData.chartData || [];
      
      // Only render analysis if we have actual data, not just instructions
      const hasActualAnalysis = findings.length > 0 && score > 0;
      
      if (!hasActualAnalysis) {
        // This is the initial instruction message, render as regular text
        return (
          <div className="w-full max-w-2xl mx-auto">
            <div className="bg-gradient-to-r from-blue-500 to-cyber-600 rounded-2xl shadow-lg overflow-hidden border border-blue-200 dark:border-cyber-700">
              <div className="p-6 md:p-8 text-white relative overflow-hidden">
                <div className="absolute top-0 right-0 opacity-10 transform translate-x-4 -translate-y-4">
                  <span className="material-icons text-9xl">shield</span>
                </div>
                <div className="relative z-10">
                  <span className="inline-block py-1.5 px-3 rounded-full bg-white/20 backdrop-blur-sm text-xs font-bold tracking-wide mb-4 border border-white/10">
                    {t.threatAnalysis}
                  </span>
                  <h3 className="text-2xl md:text-3xl font-bold mb-6">🔍 {t.checkUrlFile}</h3>
                  <div className="bg-white/10 rounded-xl p-6 backdrop-blur-sm">
                    <div className="flex items-start gap-4 mb-4">
                      <span className="material-icons text-cyber-300 text-2xl mt-1">info</span>
                      <div className="flex-1">
                        <h4 className="font-bold text-lg mb-2">{language === 'my' ? 'လမ်းညွှန်ချက်' : 'Instructions'}</h4>
                        <p className="text-base leading-relaxed opacity-95">
                          {t.analysisInstructions}
                        </p>
                      </div>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-6">
                      <div className="bg-white/5 p-4 rounded-lg">
                        <span className="material-icons text-cyber-300 text-2xl mb-2">link</span>
                        <h5 className="font-bold mb-2">{language === 'my' ? 'URL ကို ကူးထည့်ရန်' : 'Paste URL'}</h5>
                        <p className="text-sm opacity-90">
                          {language === 'my' 
                            ? 'လုံခြုံရေးအတွက် စစ်ဆေးလိုသော ဝဘ်ဆိုဒ် URL ကို ကူးထည့်ပါ။'
                            : 'Paste a website URL to check for security threats.'}
                        </p>
                      </div>
                      <div className="bg-white/5 p-4 rounded-lg">
                        <span className="material-icons text-cyber-300 text-2xl mb-2">upload_file</span>
                        <h5 className="font-bold mb-2">{language === 'my' ? 'ဖိုင်တင်ရန်' : 'Upload File'}</h5>
                        <p className="text-sm opacity-90">
                          {language === 'my' 
                            ? 'PDF, image, သို့မဟုတ် text file များကို လုံခြုံရေးစစ်ဆေးရန် တင်ပြပါ။'
                            : 'Upload PDFs, images, or text files for security analysis.'}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        );
      }
      
      // Create default chart data if missing
      const effectiveChartData = chartData.length > 0 ? chartData : 
        findings.length > 0 ? 
          findings.map((f: any, i: number) => ({
            name: f.category || `Category ${i + 1}`,
            value: 100 / findings.length,
            fill: COLORS[i % COLORS.length]
          })) : [
            { name: t.risk, value: 100, fill: '#ef4444' }
          ];
      
      const isHighRisk = ['High', 'Critical'].includes(riskLevel);
      const isSafe = ['Safe', 'Low'].includes(riskLevel);
      
      const riskColor = isSafe ? 'text-green-500' : isHighRisk ? 'text-red-500' : 'text-yellow-500';
      const borderColor = isSafe ? 'border-green-500' : isHighRisk ? 'border-red-500' : 'border-yellow-500';

      return (
        <div className="w-full max-w-2xl bg-white dark:bg-cyber-800 rounded-2xl shadow-md border border-slate-100 dark:border-cyber-700 overflow-hidden">
          <div className="flex items-center justify-between p-4 md:p-6 border-b border-slate-100 dark:border-cyber-700 bg-slate-50/50 dark:bg-black/20">
            <div className="flex items-center gap-2 text-cyber-500 font-bold uppercase text-xs tracking-wider">
              <span className="material-icons text-sm">analytics</span> {t.threatAnalysis}
            </div>
            <div className="text-base md:text-lg font-bold">
              <span className={riskColor}>{riskLevel.toUpperCase()}</span> {language === 'my' && t.risk}
            </div>
          </div>
          
          <div className="p-4 md:p-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 mb-6">
              <div className="h-40 w-full relative">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={effectiveChartData}
                      cx="50%"
                      cy="50%"
                      innerRadius={30}
                      outerRadius={60}
                      paddingAngle={5}
                      dataKey="value"
                    >
                      {effectiveChartData.map((entry: any, index: number) => (
                        <Cell key={`cell-${index}`} fill={entry.fill || COLORS[index % COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip 
                      contentStyle={{ 
                        backgroundColor: isHighRisk ? '#7f1d1d' : '#0f172a', 
                        borderColor: isHighRisk ? '#ef4444' : '#334155', 
                        color: '#fff', 
                        borderRadius: '8px' 
                      }} 
                      itemStyle={{ color: '#fff' }}
                    />
                    <Legend verticalAlign="bottom" height={36} iconType="circle" wrapperStyle={{fontSize: '12px'}}/>
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="flex flex-col justify-center items-center sm:items-start">
                <div className="text-center sm:text-left mb-4">
                  <span className={`text-4xl font-bold ${riskColor}`}>{score}</span>
                  <span className="text-slate-400 text-xs block uppercase tracking-wide">{t.securityScore}</span>
                </div>
                <div className="space-y-1 w-full">
                  {findings.slice(0, 3).map((f: any, i: number) => (
                    <div key={i} className="text-xs flex items-center gap-2 text-slate-600 dark:text-slate-300">
                      <span className={`w-1 h-1 rounded-full ${isHighRisk ? 'bg-red-500' : isSafe ? 'bg-green-500' : 'bg-yellow-500'}`}></span>
                      <span className="truncate">{f.category}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="space-y-2 mb-4">
              <h4 className="font-semibold text-xs text-slate-800 dark:text-slate-200 uppercase tracking-wide">{t.detailedFindings}</h4>
              {findings.map((f: any, i: number) => (
                <div 
                  key={i} 
                  className={`group p-3 bg-slate-50 dark:bg-cyber-900 rounded border-l-2 transition-colors duration-200 ${
                    isHighRisk ? 'border-red-500 hover:bg-red-50 dark:hover:bg-red-900/20' : 
                    isSafe ? 'border-green-500 hover:bg-green-50 dark:hover:bg-green-900/20' : 
                    'border-yellow-500 hover:bg-yellow-50 dark:hover:bg-yellow-900/20'
                  }`}
                >
                  <span className={`text-xs font-bold block mb-0.5 transition-colors ${
                    isHighRisk ? 'text-slate-500 group-hover:text-red-600 dark:group-hover:text-red-400' : 
                    isSafe ? 'text-slate-500 group-hover:text-green-600 dark:group-hover:text-green-400' : 
                    'text-slate-500 group-hover:text-yellow-600 dark:group-hover:text-yellow-400'
                  }`}>
                    {f.category.toUpperCase()}
                  </span>
                  <p className={`text-sm transition-colors ${
                    isHighRisk ? 'text-slate-700 dark:text-slate-300 group-hover:text-red-700 dark:group-hover:text-red-300' : 
                    isSafe ? 'text-slate-700 dark:text-slate-300 group-hover:text-green-700 dark:group-hover:text-green-300' : 
                    'text-slate-700 dark:text-slate-300'
                  }`}>
                    {f.details}
                  </p>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                onClick={() => onExplainRequest?.(language === 'my' ? "ဒါကို ရိုးရှင်းစွာ ရှင်းပြပေးပါ။" : "Can you explain these findings in simple terms?")}
                className="py-2 px-3 bg-blue-50 dark:bg-blue-900/20 text-blue-600 dark:text-blue-400 text-xs font-medium rounded-lg hover:bg-blue-100 dark:hover:bg-blue-900/40 transition-colors flex items-center justify-center gap-2"
              >
                <span className="material-icons text-sm">child_care</span> {t.explainSimply}
              </button>
              <button
                onClick={() => onExplainRequest?.(language === 'my' ? "နည်းပညာပိုင်းဆိုင်ရာ အသေးစိတ် ရှင်းပြပေးပါ။" : "Please provide a detailed technical explanation of these findings and mitigation steps.")}
                className="py-2 px-3 bg-purple-50 dark:bg-purple-900/20 text-purple-600 dark:text-purple-400 text-xs font-medium rounded-lg hover:bg-purple-100 dark:hover:bg-purple-900/40 transition-colors flex items-center justify-center gap-2"
              >
                <span className="material-icons text-sm">psychology</span> {t.detailedView}
              </button>
            </div>
          </div>

          <div className="p-4 border-t border-slate-100 dark:border-cyber-700 bg-slate-50 dark:bg-cyber-900/50">
            <button 
              onClick={handleCopyReport}
              className="w-full py-2 px-4 flex items-center justify-center gap-2 bg-white dark:bg-cyber-800 border border-slate-200 dark:border-cyber-600 hover:bg-slate-50 dark:hover:bg-cyber-700 text-slate-700 dark:text-slate-300 text-sm font-medium rounded-lg transition-colors"
            >
              <span className="material-icons text-sm">description</span> {t.copyReport}
            </button>
          </div>
        </div>
      );
    }

    // Default Text UI - for TEXT type messages or any other type
    return (
      <div className={`relative group max-w-full md:max-w-2xl lg:max-w-3xl rounded-2xl px-5 py-4 shadow-sm border ${
        isUser 
          ? 'bg-cyber-500 text-white rounded-tr-none border-cyber-600' 
          : 'bg-white dark:bg-cyber-800 text-slate-800 dark:text-slate-200 rounded-tl-none border-slate-100 dark:border-cyber-700'
      }`}>
        {message.attachments && message.attachments.length > 0 && (
          <div className="mb-3 flex flex-wrap gap-2">
            {message.attachments.map((att, i) => (
              att.type === 'image' ? (
                <img key={i} src={`data:${att.mimeType};base64,${att.data}`} alt="upload" className="max-h-48 rounded-lg border border-white/20" />
              ) : (
                <div key={i} className="flex items-center p-2 bg-black/10 rounded text-sm">
                  <span className="material-icons mr-2 text-base">description</span> {att.name}
                </div>
              )
            ))}
          </div>
        )}
        <div className={`prose prose-sm max-w-none ${isUser ? 'prose-invert' : 'dark:prose-invert'} leading-relaxed`}>
          <ReactMarkdown components={{
            strong: ({node, ...props}) => <span className={`${isUser ? 'text-yellow-200' : 'text-cyber-600 dark:text-cyber-400'} font-bold`} {...props} />,
            li: ({node, ...props}) => <li className="mb-1" {...props} />
          }}>
            {message.content}
          </ReactMarkdown>
        </div>
        
        {!isUser && (
          <div className="absolute bottom-2 right-2 opacity-0 group-hover:opacity-100 transition-opacity">
            <button onClick={copyToClipboard} className="p-1.5 bg-slate-100 dark:bg-black/30 rounded-md text-xs flex items-center hover:text-cyber-500 transition-colors" title={t.copy}>
              <span className="material-icons text-[14px]">content_copy</span>
            </button>
          </div>
        )}
      </div>
    );
  };

  // Avatar Components
  const BotAvatar = () => (
    <div className="w-9 h-9 md:w-11 md:h-11 shrink-0 drop-shadow-md transform hover:scale-110 transition-transform duration-200">
      <svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" className="w-full h-full">
        <defs>
          <linearGradient id="avatarShieldGrad" x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#ef4444" />
            <stop offset="50%" stopColor="#a855f7" />
            <stop offset="100%" stopColor="#3b82f6" />
          </linearGradient>
        </defs>
        <circle cx="32" cy="32" r="30" fill="url(#avatarShieldGrad)" />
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
  );

  const UserAvatar = () => (
    <div className="w-8 h-8 md:w-10 md:h-10 rounded-full bg-gradient-to-br from-slate-400 to-slate-600 flex items-center justify-center shadow-lg shrink-0 border-2 border-white dark:border-cyber-800 mt-0.5">
      {userName ? (
        <span className="text-white font-bold text-xs md:text-sm uppercase">{userName.slice(0,2)}</span>
      ) : (
        <span className="material-icons text-white text-sm md:text-xl">person</span>
      )}
    </div>
  );

  // Main Container
  return (
    <div className={`flex gap-3 md:gap-4 mb-6 w-full ${isUser ? 'flex-row-reverse' : 'flex-row'} animate-fade-in`}>
      {/* Avatar */}
      <div className="flex-shrink-0 mt-1">
        {isUser ? <UserAvatar /> : <BotAvatar />}
      </div>

      {/* Message Bubble Container */}
      <div className={`flex flex-col max-w-[85%] md:max-w-[75%] ${isUser ? 'items-end' : 'items-start'}`}>
        {/* Name Label */}
        <span className="text-[10px] text-slate-400 mb-1 px-1">
          {isUser ? t.you : t.cyberAdvisor}
        </span>

        {/* Render the actual content */}
        {renderContent()}
      </div>
    </div>
  );
};

// Export initialization function
export const initializeChatState = () => {
  try {
    console.log('Initializing chat state from localStorage...');
    
    // Load persisted messages
    const persistedMessages = loadPersistedMessages();
    console.log(`Loaded ${persistedMessages.length} persisted messages`);
    
    // Load active quiz sessions
    const activeSessions = loadActiveQuizSession();
    console.log(`Found ${Object.keys(activeSessions).length} active quiz sessions`);
    
    // Restore any incomplete sessions
    Object.keys(activeSessions).forEach(sessionId => {
      const session = activeSessions[sessionId];
      if (!session.finished && session.currentQuestion < session.totalQuestions) {
        console.log('Found active session:', sessionId, session);
      }
    });
    
    // Clean up old data
    cleanupOldData();
    
    // Return the persisted messages
    return persistedMessages;
  } catch (error) {
    console.error('Error initializing chat state:', error);
    return [];
  }
};

// Export function to clear all chat data
export const clearAllChatData = () => {
  try {
    localStorage.removeItem(STORAGE_KEY);
    localStorage.removeItem(QUIZ_SESSION_KEY);
    localStorage.removeItem(CHAT_STORAGE_KEY);
    localStorage.removeItem(SESSION_STORAGE_KEY);
    console.log('Cleared all chat data from localStorage');
    return true;
  } catch (error) {
    console.error('Error clearing chat data:', error);
    return false;
  }
};

// Export function to get chat stats
export const getChatStats = () => {
  try {
    const persistedMessages = loadPersistedMessages();
    const progress = loadQuizProgress();
    const activeSessions = loadActiveQuizSession();
    const stored = localStorage.getItem(SESSION_STORAGE_KEY);
    const sessions = stored ? Object.keys(JSON.parse(stored)).length : 0;
    
    return {
      messageCount: persistedMessages.length,
      quizProgressCount: Object.keys(progress).length,
      activeQuizSessions: Object.keys(activeSessions).length,
      sessionCount: sessions,
      lastUpdated: new Date().toISOString()
    };
  } catch (error) {
    console.error('Error getting chat stats:', error);
    return {
      messageCount: 0,
      quizProgressCount: 0,
      activeQuizSessions: 0,
      sessionCount: 0,
      lastUpdated: new Date().toISOString()
    };
  }
};