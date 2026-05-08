import React, { createContext, useContext, useState, useEffect } from 'react';
import { maxxieApi, type AgentModel } from '@/api/maxxieAgent';

interface ModelContextType {
  activeModelId: string | null;
  setActiveModelId: (id: string) => void;
  models: AgentModel[];
  isLoading: boolean;
}

export function ModelIcon({ name }: { name: string }) {
    if (name?.toLowerCase().includes('llama')) return <span className="text-[10px] font-bold text-purple-500">🦙</span>;
    if (name?.toLowerCase().includes('mistral')) return <span className="text-[10px] font-bold text-blue-500">M</span>;
    if (name?.toLowerCase().includes('deepseek')) return <span className="text-[10px] font-bold text-emerald-500">DS</span>;
    if (name?.toLowerCase().includes('gemma')) return <span className="text-[10px] font-bold text-blue-400">G</span>;
    if (name?.toLowerCase().includes('qwen')) return <span className="text-[10px] font-bold text-violet-500">Q</span>;
    return <span className="text-[10px] font-bold text-muted-foreground">AI</span>;
}

const ModelContext = createContext<ModelContextType | undefined>(undefined);

export function ModelProvider({ children }: { children: React.ReactNode }) {
  const [models, setModels] = useState<AgentModel[]>([]);
  const [activeModelId, setActiveModelId] = useState<string | null>(localStorage.getItem('maxxie_active_model'));
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    maxxieApi.listModels().then(res => {
      setModels(res.models);
      if (res.models.length > 0 && !localStorage.getItem('maxxie_active_model')) {
        const defaultModel = res.models[0].id;
        setActiveModelId(defaultModel);
        localStorage.setItem('maxxie_active_model', defaultModel);
      }
      setIsLoading(false);
    }).catch(err => {
      console.error('Failed to fetch models:', err);
      setIsLoading(false);
    });
  }, []);

  const handleSetActiveModel = (id: string) => {
    setActiveModelId(id);
    localStorage.setItem('maxxie_active_model', id);
  };

  return (
    <ModelContext.Provider value={{ 
      activeModelId, 
      setActiveModelId: handleSetActiveModel, 
      models, 
      isLoading 
    }}>
      {children}
    </ModelContext.Provider>
  );
}

export function useModel() {
  const context = useContext(ModelContext);
  if (context === undefined) {
    throw new Error('useModel must be used within a ModelProvider');
  }
  return context;
}
