import AsyncStorage from '@react-native-async-storage/async-storage';

export interface SavedProject {
  id: string;
  name: string;
  templateId: string;
  inputs: Record<string, number>;
  selects: Record<string, string>;
  savedAt: string;
}

export interface SavedProjectSummary {
  id: string;
  name: string;
  templateId: string;
  savedAt: string;
}

const INDEX_KEY = '@carpentersmate/projects-index';
const projectKey = (id: string) => `@carpentersmate/projects/${id}`;

export const ProjectStore = {
  async saveProject(project: SavedProject): Promise<void> {
    await AsyncStorage.setItem(projectKey(project.id), JSON.stringify(project));
    const index = await ProjectStore.listProjects();
    const existing = index.findIndex(p => p.id === project.id);
    const summary: SavedProjectSummary = {
      id: project.id,
      name: project.name,
      templateId: project.templateId,
      savedAt: project.savedAt,
    };
    if (existing >= 0) index[existing] = summary;
    else index.push(summary);
    await AsyncStorage.setItem(INDEX_KEY, JSON.stringify(index));
  },

  async loadProject(id: string): Promise<SavedProject | null> {
    const data = await AsyncStorage.getItem(projectKey(id));
    return data ? JSON.parse(data) : null;
  },

  async listProjects(): Promise<SavedProjectSummary[]> {
    const data = await AsyncStorage.getItem(INDEX_KEY);
    return data ? JSON.parse(data) : [];
  },

  async deleteProject(id: string): Promise<void> {
    await AsyncStorage.removeItem(projectKey(id));
    const index = await ProjectStore.listProjects();
    const filtered = index.filter(p => p.id !== id);
    await AsyncStorage.setItem(INDEX_KEY, JSON.stringify(filtered));
  },
};
