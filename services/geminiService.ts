import { Message, KnowledgeLevel, Attachment, MessageType, ChatMode } from "../types";
import { 
  sendMessageToOllama, 
  checkOllamaAvailable, 
  getAvailableModels,
  generateLocalQuizFeedback 
} from './ollamaService';

const BACKEND_URL = import.meta.env.VITE_BACKEND_URL || 'http://localhost:5000';

const getHeaders = () => {
  const token = localStorage.getItem('cyber_token');
  if (!token) {
    console.error('No authentication token found');
    return { 
      'Content-Type': 'application/json'
    };
  }
  return { 
    'Content-Type': 'application/json',
    'Authorization': `Bearer ${token}`
  };
};

// Main function for Gemini API calls with Ollama fallback
export const sendMessageToGemini = async (
  history: Message[],
  currentMessage: string,
  attachments: Attachment[],
  userLevel: KnowledgeLevel,
  language: 'en' | 'my',
  mode: ChatMode,
  sessionId?: string
): Promise<any> => {
  try {
    console.log('Sending to Gemini API:', {
      language,
      mode,
      messageLength: currentMessage.length,
      hasAttachments: attachments.length > 0
    });

    const cleanHistory = history.map(msg => ({
      role: msg.role,
      content: msg.content,
      type: msg.type
    }));

    const response = await fetch(`${BACKEND_URL}/api/chat`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({
        sessionId,
        history: cleanHistory,
        message: currentMessage,
        attachments,
        userLevel,
        language,
        mode
      })
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error('Gemini API error:', errorText);
      
      if (response.status === 401) {
        throw new Error('Authentication failed. Please login again.');
      }
      
      throw new Error(`Server error: ${response.status}`);
    }

    const responseData = await response.json();

    console.log('Gemini response received:', {
      mode,
      language,
      type: responseData.type,
      contentLength: responseData.content?.length || 0
    });

    // Validate response
    if (responseData.content) {
      const content = responseData.content.trim();
      const isComplete = /[.!?။]\s*$/.test(content) && 
                       !content.endsWith('...') && 
                       !content.endsWith('////') &&
                       content.length > 10;
      
      if (!isComplete) {
        console.warn('Response may be incomplete:', {
          length: content.length,
          endsWith: content.slice(-20)
        });
      }
    }

    let messageType = responseData.type || MessageType.TEXT;
    
    if (mode === 'analysis' && messageType !== MessageType.ANALYSIS) {
      messageType = MessageType.ANALYSIS;
    } else if (mode === 'quiz' && messageType !== MessageType.QUIZ) {
      messageType = MessageType.QUIZ;
    }

    return {
      text: responseData.content || (language === 'my' 
        ? 'တောင်းပန်ပါတယ်။ အဖြေမရခဲ့ပါ။ ကျေးဇူးပြု၍ ထပ်ကြိုးစားပါ။' 
        : 'Sorry, no response received. Please try again.'),
      type: messageType,
      analysisData: responseData.analysisData || null,
      quizData: responseData.quizData || null
    };
    
  } catch (error: any) {
    console.error("Gemini API Error:", error);
    
    // Return error without fallback - App.tsx will handle Ollama fallback
    return { 
      text: language === 'my' 
        ? `⚠️ Gemini API အမှား: ${error.message || 'ဆာဗာနှင့် ချိတ်ဆက်ရာတွင် ပြဿနာရှိပါသည်။'}`
        : `⚠️ Gemini API Error: ${error.message || 'There was a problem connecting to the server.'}`, 
      type: MessageType.TEXT 
    };
  }
};

// Check if Gemini API is available
export const checkGeminiAvailable = async (): Promise<boolean> => {
  try {
    const response = await fetch(`${BACKEND_URL}/api/ai-status`, {
      signal: AbortSignal.timeout(3000),
      headers: getHeaders()
    });
    
    if (response.ok) {
      const data = await response.json();
      return data.online === true;
    }
    return false;
  } catch (error) {
    console.log('Gemini API is not available:', error);
    return false;
  }
};

// Export Ollama functions for backward compatibility
export { 
  sendMessageToOllama, 
  checkOllamaAvailable, 
  getAvailableModels,
  generateLocalQuizFeedback 
};

// Helper function for API calls
export const api = {
  async register(data: any) {
    const res = await fetch(`${BACKEND_URL}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data)
    });
    if (!res.ok) {
      const error = await res.json().catch(() => ({ error: 'Registration failed' }));
      throw new Error(error.error || 'Registration failed');
    }
    return res.json();
  },

  async login(data: any) {
    const res = await fetch(`${BACKEND_URL}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data)
    });
    if (!res.ok) {
      const error = await res.json().catch(() => ({ error: 'Login failed' }));
      throw new Error(error.error || 'Login failed');
    }
    return res.json();
  },

  async getSessions() {
    const res = await fetch(`${BACKEND_URL}/api/sessions`, { headers: getHeaders() });
    if (!res.ok) {
      console.error('Failed to get sessions');
      return [];
    }
    return res.json();
  },

  async createSession(title?: string, mode?: ChatMode) {
    const res = await fetch(`${BACKEND_URL}/api/sessions`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({ title, mode })
    });
    return res.json();
  },

  async getMessages(sessionId: string) {
    const res = await fetch(`${BACKEND_URL}/api/sessions/${sessionId}/messages`, { headers: getHeaders() });
    if (!res.ok) {
      console.error('Failed to get messages');
      return [];
    }
    return res.json();
  },

  async sendMessage(payload: any) {
    const res = await fetch(`${BACKEND_URL}/api/chat`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload)
    });
    if (!res.ok) {
      const error = await res.json().catch(() => ({ error: 'Server error' }));
      throw new Error(error.error || 'Server connection lost.');
    }
    return res.json();
  }
};