export enum KnowledgeLevel {
  Beginner = 'Beginner',
  Intermediate = 'Intermediate',
  Advanced = 'Advanced',
}

export type ChatMode = 'normal' | 'quiz' | 'learning' | 'analysis';

export interface User {
  id: string;
  _id?: string;
  name: string;
  email: string;
  knowledgeLevel: KnowledgeLevel;
}

export enum MessageType {
  TEXT = 'text',
  QUIZ = 'quiz',
  ANALYSIS = 'analysis',
  QUIZ_RESULT = 'quiz_result'
}

export interface AnalysisResult {
  riskLevel: 'Safe' | 'Low' | 'Medium' | 'High' | 'Critical';
  score: number;
  findings: Array<{ category: string; details: string }>;
  chartData: Array<{ name: string; value: number; fill?: string }>;
  summary?: string;
}

export interface QuizQuestion {
  id: string;
  question: string;
  options: string[];
  correctAnswerIndex: number;
  explanation: string;
}

export interface QuizData {
  _id?: string;
  // For single questions
  question?: string;
  options?: string[];
  correctAnswerIndex?: number;
  explanation?: string;
  
  // For lesson quizzes (multiple questions)
  questions?: QuizQuestion[];
  lessonId?: string;
  lessonTitle?: string;
  
  category?: string;
  difficulty?: string;
  previousAnswer?: {
    selectedIndex: number;
    isCorrect: boolean;
    explanation: string;
  };
  userSelectedIndex?: number;
  score?: number;
  total?: number;
  percentage?: number;
  feedback?: string;
  answers?: Array<{
    questionNumber?: number;
    selectedIndex?: number;
    isCorrect?: boolean;
    questionId?: string;
    timestamp?: Date;
  }>;
  completedAt?: Date;
  questionMy?: string;
  optionsMy?: string[];
  explanationMy?: string;
  isCorrect?: boolean;
  currentQuestion?: number;
  totalQuestions?: number;
  sessionId?: string; // Added to track which session this quiz belongs to
  isLessonQuiz?: boolean; // Flag to indicate if it's part of a lesson quiz
}

export interface Message {
  id?: string;
  _id?: string;
  role: 'user' | 'model';
  content: string;
  type: MessageType;
  timestamp: number;
  quizData?: QuizData;
  analysisData?: AnalysisResult;
  attachments?: Attachment[];
}

export interface Attachment {
  type: 'image' | 'file';
  mimeType: string;
  data: string;
  name: string;
}

export interface QuizSessionState {
  quizSessionId: string | null;
  quizQuestions: QuizData[];
  quizAnswers: Array<{questionId: string, selectedIndex: number, isCorrect: boolean}>;
  currentQuizIndex: number;
  quizFinished: boolean;
  quizScore: {score: number, total: number} | null;
  quizFeedback: string;
  chatMode: ChatMode;
}

export interface ChatSession {
  id: string;
  _id?: string;
  title: string;
  mode?: ChatMode;
  lastUpdated: number;
  messages: Message[];
  quizActive?: boolean;
  quizFinished?: boolean;
  quizState?: QuizSessionState;
}

export interface Lesson {
  id: string;
  lessonId: string;
  title: string;
  titleMy: string;
  content: string;
  contentMy: string;
  summary: string;
  summaryMy: string;
  category: string;
  difficulty: 'Beginner' | 'Intermediate' | 'Advanced';
  order: number;
  estimatedTime: number;
  completed: boolean;
  score: number;
  keyPoints: string[];
  keyPointsMy: string[];
  lastAccessed: string | null;
}

export interface LessonQuiz {
  id: string;
  lessonId: string;
  lessonTitle: string;
  questions: QuizQuestion[];
  totalQuestions: number;
  passingScore: number;
}

export interface QuizQuestion {
  id: string;
  question: string;
  options: string[];
  correctIndex: number;
  explanation?: string;
  difficulty: 'Beginner' | 'Intermediate' | 'Advanced';
}

export interface UserProgress {
  completed: number;
  total: number;
  completionRate: number;
  streak: number;
  averageScore: number;
  totalTimeSpent: number;
  categoryProgress: Array<{
    category: string;
    completed: number;
    total: number;
    percentage: number;
  }>;
}

export interface UserProgress {
  total: number;
  completed: number;
  inProgress: number;
  notStarted: number;
  completionRate: number;
  categoryProgress: Array<{
    category: string;
    completed: number;
    total: number;
    percentage: number;
  }>;
  nextLesson: Lesson | null;
  streak: number;
  averageScore: number;
  totalTimeSpent: number;
}

export interface LessonQuiz {
  lessonId: string;
  lessonTitle: string;
  questions: Array<{
    id: string;
    question: string;
    options: string[];
    correctAnswerIndex: number;
    explanation: string;
  }>;
  totalQuestions: number;
}