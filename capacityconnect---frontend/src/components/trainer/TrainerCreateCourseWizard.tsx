import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Save,
  Check,
  CheckCircle2,
  Clock,
  Layers,
  BookOpen,
  Upload,
  X,
  Plus,
  Trash2,
  Globe,
  BarChart2,
  HelpCircle,
  FileText,
  Video,
  Presentation,
  Lock,
  Play,
  GripVertical,
  ChevronDown,
  ChevronRight,
  Download,
  MoreVertical,
  Bold,
  Italic,
  Underline,
  List,
  ListOrdered,
  Link,
  Image as ImageIcon,
  Code,
  Zap,
  Sparkles,
  Eye,
  Send,
  AlertCircle,
  Share2,
  Bookmark,
  ChevronLeft,
  Volume2,
  Tv,
  Loader2,
} from 'lucide-react';
import { TrainerCourse } from '../../types';
import { BlockRichEditor, EditorBlock } from './editor/BlockRichEditor';
import { VideoLessonEditor } from './editor/VideoLessonEditor';
import { PresentationLessonEditor } from './editor/PresentationLessonEditor';
import { QuizLessonEditor, QuizLessonConfig } from './editor/QuizLessonEditor';
import { DocumentLessonEditor } from './editor/DocumentLessonEditor';
import { KeyTakeawaysContainer, TakeawayCard } from './editor/KeyTakeawaysEditor';
import { PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import { LessonResourcesPanel, LessonResourceFile } from './editor/LessonResourcesPanel';

interface TrainerCreateCourseWizardProps {
  onCancel: () => void;
  onCourseCreated: (course: TrainerCourse) => Promise<TrainerCourse | void> | void;
  showToast: (msg: string) => void;
  initialCourse?: TrainerCourse | null;
  onCourseUpdated?: (course: TrainerCourse) => Promise<TrainerCourse | void> | void;
  onPublishComplete?: (status: 'Active' | 'Draft') => void;
}

interface ResourceItem {
  id: string;
  name: string;
  type: 'pdf' | 'ppt' | 'xls';
  size: string;
}

interface LessonItem {
  id: string;
  num: string;
  title: string;
  type: 'text' | 'video' | 'quiz' | 'presentation' | 'document';
  duration: string;
  completed?: boolean;
  locked?: boolean;
  contentHeading?: string;
  contentBody?: string;
  keyTakeaways?: string[];
  takeawaysItems?: any[];
  takeawayCards?: TakeawayCard[];
  blocks?: EditorBlock[];
  videoUrl?: string;
  presentationUrl?: string;
  presentationFileName?: string;
  documentUrl?: string;
  documentFileName?: string;
  quizConfig?: QuizLessonConfig;
  resources: ResourceItem[];
}

interface ModuleItem {
  id: string;
  code: string;
  title: string;
  lessonsCount: number;
  completed?: boolean;
  isExpanded?: boolean;
  lessons: LessonItem[];
}

export const TrainerCreateCourseWizard: React.FC<TrainerCreateCourseWizardProps> = ({
  onCancel,
  onCourseCreated,
  showToast,
  initialCourse,
  onCourseUpdated,
  onPublishComplete,
}) => {
  // Stepper: 1: Basic Details, 2: Course Structure, 3: Review & Publish
  const [currentStep, setCurrentStep] = useState<1 | 2 | 3>(1);

  // STEP 1 STATE: Basic Details
  const [courseTitle, setCourseTitle] = useState(
    initialCourse?.title || 'Cyclone Track Analysis & Dvorak Technique'
  );
  const [courseCategory, setCourseCategory] = useState(
    initialCourse?.category || 'Meteorology'
  );
  const [courseLevel, setCourseLevel] = useState<'Beginner' | 'Intermediate' | 'Advanced'>(
    (initialCourse?.level as any) || 'Intermediate'
  );
  const [courseLanguage, setCourseLanguage] = useState('English');
  const [shortDescription, setShortDescription] = useState(
    initialCourse?.description ||
      'A hands-on training course on cyclone tracking, intensity estimation and the Dvorak technique using satellite and observational data.'
  );
  const [learningObjectives, setLearningObjectives] = useState<string[]>([
    'Understand the structure and evolution of tropical cyclones.',
    'Apply the Dvorak technique for intensity estimation.',
    'Analyze satellite and model data for track forecasting.',
  ]);
  const [newObjective, setNewObjective] = useState('');
  const [isAddingObjective, setIsAddingObjective] = useState(false);

  // Thumbnail & Details
  const [thumbnailUrl, setThumbnailUrl] = useState<string>(
    '/assets/aistudio/Screenshot_2026-10-19_204608_6bbe42ed.png'
  );
  const [durationHours, setDurationHours] = useState(initialCourse?.duration || '24 Hours');
  const [modulesCount, setModulesCount] = useState(initialCourse?.modulesCount || 6);
  const [estimatedLessons, setEstimatedLessons] = useState(
    initialCourse ? initialCourse.modulesCount * 4 : 24
  );
  const [tags, setTags] = useState<string[]>(['Cyclone', 'Dvorak', 'Satellite', 'Forecasting']);
  const [newTagInput, setNewTagInput] = useState('');
  const [isAddingTag, setIsAddingTag] = useState(false);

  // STEP 2 STATE: Course Structure & Content
  const [modules, setModules] = useState<ModuleItem[]>([
    {
      id: 'mod-1',
      code: 'M1',
      title: 'Introduction to Cyclones',
      lessonsCount: 4,
      completed: true,
      isExpanded: false,
      lessons: [
        {
          id: 'l-1-1',
          num: '1.1',
          title: 'Thermodynamics of Tropical Cyclones',
          type: 'text',
          duration: '35 mins',
          completed: true,
          contentHeading: 'Thermodynamics of Tropical Cyclones',
          contentBody: 'Examines energy flux from warm sea surfaces and boundary layer convergence fueling cyclogenesis.',
          keyTakeaways: ['SST > 26.5°C is essential', 'Latent heat release fuels the vortex'],
          resources: [{ id: 'r-1', name: 'Thermo_Basics.pdf', type: 'pdf', size: '2.1 MB' }],
        },
      ],
    },
    {
      id: 'mod-2',
      code: 'M2',
      title: 'Meteorological Observations',
      lessonsCount: 4,
      completed: true,
      isExpanded: false,
      lessons: [
        {
          id: 'l-2-1',
          num: '2.1',
          title: 'Surface and Buoy Observations in North Indian Ocean',
          type: 'text',
          duration: '45 mins',
          completed: true,
          contentHeading: 'Surface & Marine Observational Arrays',
          contentBody: 'Real-time observation integration with RAMA buoys, coastal AWS and ship reports.',
          keyTakeaways: ['High temporal cadence surface pressure falls indicate vortex proximity.'],
          resources: [{ id: 'r-2', name: 'Observational_SOP.pdf', type: 'pdf', size: '1.8 MB' }],
        },
      ],
    },
    {
      id: 'mod-3',
      code: 'M3',
      title: 'Track Forecasting',
      lessonsCount: 4,
      completed: false,
      isExpanded: true,
      lessons: [
        {
          id: 'l-3-1',
          num: '3.1',
          title: 'Track forecasting - Overview',
          type: 'text',
          duration: '30 mins',
          completed: true,
          contentHeading: 'Synoptic Steering & Environmental Flows',
          contentBody: 'Subtropical ridges and mid-tropospheric steering currents controlling storm transit vectors.',
          keyTakeaways: ['500 hPa geopotential height contours govern deep-layer steering.'],
          resources: [{ id: 'r-3-1', name: 'Steering_Flow_Guide.pdf', type: 'pdf', size: '2.4 MB' }],
        },
        {
          id: 'l-3-2',
          num: '3.2',
          title: 'Numerical models for track prediction',
          type: 'text',
          duration: '45 mins',
          completed: false,
          contentHeading: 'Numerical models for track prediction',
          contentBody:
            'Numerical Weather Prediction (NWP) models are used to estimate the future track of a tropical cyclone by solving the governing equations of atmospheric motion. These models assimilate observational data and generate forecast guidance at different lead times.',
          keyTakeaways: [
            'NWP models predict cyclone track, intensity and structure.',
            'Common models: GFS, ECMWF, HWRF and IMD-GFS.',
            'Ensemble forecasting helps to quantify uncertainty.',
          ],
          resources: [
            { id: 'r-3-2-a', name: 'NWP_Models_Overview.pdf', type: 'pdf', size: '3.4 MB' },
            { id: 'r-3-2-b', name: 'Model_Comparison.pptx', type: 'ppt', size: '5.8 MB' },
            { id: 'r-3-2-c', name: 'Track_Forecast_Data.xlsx', type: 'xls', size: '1.2 MB' },
          ],
        },
        {
          id: 'l-3-3',
          num: '3.3',
          title: 'Ensemble forecasting & uncertainty',
          type: 'video',
          duration: '40 mins',
          locked: true,
          contentHeading: 'Ensemble Prediction Systems (EPS)',
          contentBody: 'Probabilistic track cones and strike probability maps derived from GEFS and ECMWF-EPS.',
          keyTakeaways: ['Ensemble spread indicates forecast confidence horizon.'],
          resources: [],
        },
        {
          id: 'l-3-4',
          num: '3.4',
          title: 'Case study - Recent cyclone',
          type: 'presentation',
          duration: '50 mins',
          locked: true,
          contentHeading: 'Post-Event Verification of Very Severe Cyclonic Storm',
          contentBody: 'Operational case breakdown comparing track error envelopes and landfall point verification.',
          keyTakeaways: ['Multi-model consensus beats single deterministic runs.'],
          resources: [],
        },
      ],
    },
    {
      id: 'mod-4',
      code: 'M4',
      title: 'Dvorak Technique',
      lessonsCount: 4,
      completed: false,
      isExpanded: false,
      lessons: [
        {
          id: 'l-4-1',
          num: '4.1',
          title: 'Enhanced Infrared (EIR) & T-Number Assignment',
          type: 'text',
          duration: '45 mins',
          contentHeading: 'Dvorak EIR Curve Analysis',
          contentBody: 'Classification of CDO, curved band, and eye patterns using standardized temperature scales.',
          keyTakeaways: ['T-number correlates with central pressure and sustained surface winds.'],
          resources: [{ id: 'r-4-1', name: 'Dvorak_Manual_WMO.pdf', type: 'pdf', size: '4.2 MB' }],
        },
      ],
    },
    {
      id: 'mod-5',
      code: 'M5',
      title: 'Data Analysis & Interpretation',
      lessonsCount: 3,
      completed: false,
      isExpanded: false,
      lessons: [
        {
          id: 'l-5-1',
          num: '5.1',
          title: 'Doppler Radar Radial Velocity & Reflectivity Products',
          type: 'text',
          duration: '40 mins',
          contentHeading: 'Radar Eyewall Structure Interpretation',
          contentBody: 'Deciphering mesocyclone signatures, velocity doublets, and spiral band rainfall rates.',
          keyTakeaways: ['DWR provides critical velocity signatures during 24h pre-landfall.'],
          resources: [],
        },
      ],
    },
    {
      id: 'mod-6',
      code: 'M6',
      title: 'Assessment & Final Quiz',
      lessonsCount: 2,
      completed: false,
      isExpanded: false,
      lessons: [
        {
          id: 'l-6-1',
          num: '6.1',
          title: 'Operational Track Forecast Simulation Test',
          type: 'quiz',
          duration: '60 mins',
          contentHeading: 'Operational Evaluation Assessment',
          contentBody: 'Comprehensive simulation test requiring trainees to issue track bulletins from raw data.',
          keyTakeaways: ['Minimum 70% passing score required for competency certification.'],
          resources: [],
        },
      ],
    },
  ]);

  // Course Structure Panel Collapse/Expand State
  const [isStructureCollapsed, setIsStructureCollapsed] = useState<boolean>(false);

  const [activeModuleId, setActiveModuleId] = useState<string>('mod-3');
  const [activeLessonId, setActiveLessonId] = useState<string>('l-3-2');

  // Interactive Trainee Course Preview Modal State
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  const [previewModuleIdx, setPreviewModuleIdx] = useState(0);
  const [previewLessonIdx, setPreviewLessonIdx] = useState(0);
  const [previewTab, setPreviewTab] = useState<'materials' | 'notes' | 'discussion'>('materials');
  const [previewNotes, setPreviewNotes] = useState('My personal study notes for this lesson...');

  // Active Lesson Editor State
  const activeModule = modules.find((m) => m.id === activeModuleId) || modules[0];
  const activeLesson =
    activeModule?.lessons.find((l) => l.id === activeLessonId) || activeModule?.lessons[0];

  const [lessonTitle, setLessonTitle] = useState(
    activeLesson?.title || 'Numerical models for track prediction'
  );
  const [lessonType, setLessonType] = useState<'text' | 'video' | 'quiz' | 'presentation' | 'document'>(
    activeLesson?.type || 'text'
  );
  const [lessonHeading, setLessonHeading] = useState(
    activeLesson?.contentHeading || 'Numerical models for track prediction'
  );
  const [lessonBody, setLessonBody] = useState(
    activeLesson?.contentBody ||
      'Numerical Weather Prediction (NWP) models are used to estimate the future track of a tropical cyclone by solving the governing equations of atmospheric motion. These models assimilate observational data and generate forecast guidance at different lead times.'
  );
  const [lessonTakeaways, setLessonTakeaways] = useState<string[]>(
    activeLesson?.keyTakeaways || [
      'NWP models predict cyclone track, intensity and structure.',
      'Common models: GFS, ECMWF, HWRF and IMD-GFS.',
      'Ensemble forecasting helps to quantify uncertainty.',
    ]
  );
  const [lessonResources, setLessonResources] = useState<ResourceItem[]>(
    activeLesson?.resources || [
      { id: 'r-3-2-a', name: 'NWP_Models_Overview.pdf', type: 'pdf', size: '3.4 MB' },
      { id: 'r-3-2-b', name: 'Model_Comparison.pptx', type: 'ppt', size: '5.8 MB' },
      { id: 'r-3-2-c', name: 'Track_Forecast_Data.xlsx', type: 'xls', size: '1.2 MB' },
    ]
  );

  // New Resource modal/prompt
  const [isAddingResource, setIsAddingResource] = useState(false);
  const [newResourceName, setNewResourceName] = useState('');
  const [newResourceType, setNewResourceType] = useState<'pdf' | 'ppt' | 'xls'>('pdf');

  // Course Save Status State
  const [saveStatus, setSaveStatus] = useState<'idle' | 'unsaved' | 'saving' | 'saved' | 'failed'>('idle');
  const [publishingStatus, setPublishingStatus] = useState<'Active' | 'Draft' | null>(null);
  const [activeCourseId, setActiveCourseId] = useState<string | null>(initialCourse?.id || null);

  // New Module prompt
  const [isAddingModule, setIsAddingModule] = useState(false);
  const [newModuleTitle, setNewModuleTitle] = useState('');

  // Step 1 Objective & Tag Helpers
  const handleAddObjective = () => {
    if (!newObjective.trim()) return;
    setLearningObjectives((prev) => [...prev, newObjective.trim()]);
    setNewObjective('');
    setIsAddingObjective(false);
  };

  const handleAddTag = () => {
    const trimmed = newTagInput.trim();
    if (!trimmed) return;
    if (!tags.includes(trimmed)) {
      setTags((prev) => [...prev, trimmed]);
    }
    setNewTagInput('');
    setIsAddingTag(false);
  };

  const handleRemoveTag = (tagToRemove: string) => {
    setTags((prev) => prev.filter((t) => t !== tagToRemove));
  };

  // Switch active lesson
  const handleSelectLesson = (moduleId: string, lesson: LessonItem) => {
    setActiveModuleId(moduleId);
    setActiveLessonId(lesson.id);
    setLessonTitle(lesson.title);
    setLessonType(lesson.type);
    setLessonHeading(lesson.contentHeading || lesson.title);
    setLessonBody(
      lesson.contentBody ||
        'Comprehensive operational curriculum lesson notes and meteorological principles.'
    );
    setLessonTakeaways(
      lesson.keyTakeaways || [
        'Understand synoptic context and radar/satellite integration.',
        'Follow IMD standard operational procedure.',
      ]
    );
    setLessonResources(lesson.resources || []);
  };

  // Toggle Module expansion
  const handleToggleModule = (modId: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setModules((prev) =>
      prev.map((m) => (m.id === modId ? { ...m, isExpanded: !m.isExpanded } : m))
    );
  };

  // Add Module - Automatically creates first lesson and expands/selects it
  const handleCreateModule = () => {
    if (!newModuleTitle.trim()) return;
    const modIdx = modules.length + 1;
    const newLessonId = `l-${Date.now()}-1`;
    const newModId = `mod-${Date.now()}`;
    const newLessonTitle = `${newModuleTitle.trim()} - Fundamentals`;

    const initialLesson: LessonItem = {
      id: newLessonId,
      num: `${modIdx}.1`,
      title: newLessonTitle,
      type: 'text',
      duration: '30 mins',
      contentHeading: newLessonTitle,
      contentBody:
        'Comprehensive operational lesson notes, meteorological guidance, and synoptic references.',
      keyTakeaways: ['Core operational takeaway for this module.'],
      takeawaysItems: [
        {
          id: `tk-${Date.now()}`,
          heading: 'Core Objective',
          content: 'Understand synoptic foundation and operational validation.',
        },
      ],
      blocks: [
        {
          id: `blk-${Date.now()}-1`,
          type: 'h1',
          content: newLessonTitle,
        },
        {
          id: `blk-${Date.now()}-2`,
          type: 'paragraph',
          content:
            'Comprehensive operational lesson notes, meteorological guidance, and synoptic references.',
        },
      ],
      resources: [],
    };

    const newMod: ModuleItem = {
      id: newModId,
      code: `M${modIdx}`,
      title: newModuleTitle.trim(),
      lessonsCount: 1,
      isExpanded: true,
      lessons: [initialLesson],
    };

    setModules((prev) => [...prev, newMod]);
    setModulesCount((prev) => prev + 1);
    setEstimatedLessons((prev) => prev + 1);
    setNewModuleTitle('');
    setIsAddingModule(false);

    // Automatically expand and select the newly created lesson
    handleSelectLesson(newModId, initialLesson);
    showToast(`Created Module M${modIdx} with Lesson ${modIdx}.1`);
  };

  // Add Resource
  const handleAddResourceItem = () => {
    if (!newResourceName.trim()) return;
    const newRes: ResourceItem = {
      id: `res-${Date.now()}`,
      name: newResourceName.endsWith(`.${newResourceType}`)
        ? newResourceName
        : `${newResourceName}.${newResourceType}`,
      type: newResourceType,
      size: `${(Math.random() * 4 + 1).toFixed(1)} MB`,
    };
    setLessonResources((prev) => {
      const updated = [...prev, newRes];
      // update active lesson resources inside modules state
      setModules((prevMods) =>
        prevMods.map((m) =>
          m.id === activeModuleId
            ? {
                ...m,
                lessons: m.lessons.map((l) =>
                  l.id === activeLessonId ? { ...l, resources: updated } : l
                ),
              }
            : m
        )
      );
      return updated;
    });
    setNewResourceName('');
    setIsAddingResource(false);
    showToast(`Attached ${newRes.name} to lesson.`);
  };

  // Sync active lesson details back into module tree
  const updateActiveLessonData = (field: 'title' | 'type' | 'heading' | 'body', value: string) => {
    if (field === 'title') setLessonTitle(value);
    if (field === 'type') setLessonType(value as any);
    if (field === 'heading') setLessonHeading(value);
    if (field === 'body') setLessonBody(value);

    setModules((prev) =>
      prev.map((m) =>
        m.id === activeModuleId
          ? {
              ...m,
              lessons: m.lessons.map((l) => {
                if (l.id !== activeLessonId) return l;
                return {
                  ...l,
                  title: field === 'title' ? value : l.title,
                  type: field === 'type' ? (value as any) : l.type,
                  contentHeading: field === 'heading' ? value : l.contentHeading,
                  contentBody: field === 'body' ? value : l.contentBody,
                };
              }),
            }
          : m
      )
    );
  };

  // Delete Module
  const handleDeleteModule = (modId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (modules.length <= 1) {
      showToast('Course must have at least one module.');
      return;
    }
    setModules((prev) => prev.filter((m) => m.id !== modId));
    setModulesCount((prev) => Math.max(1, prev - 1));
    showToast('Module deleted.');
  };

  // Add Lesson to Module
  const handleAddLessonToModule = (modId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const mod = modules.find((m) => m.id === modId);
    if (!mod) return;
    const lessonIdx = mod.lessons.length + 1;
    const newLessonTitle = `Lesson ${lessonIdx}: New Topic`;
    const newLesId = `l-${Date.now()}`;
    const newLes: LessonItem = {
      id: newLesId,
      num: `${mod.code.replace('M', '')}.${lessonIdx}`,
      title: newLessonTitle,
      type: 'text',
      duration: '30 mins',
      contentHeading: newLessonTitle,
      contentBody: 'Enter comprehensive operational lesson notes here.',
      keyTakeaways: ['Key operational meteorology takeaway.'],
      takeawaysItems: [
        {
          id: `tk-${Date.now()}`,
          heading: 'Core Objective',
          content: 'Understand synoptic foundation and operational validation.',
        },
      ],
      blocks: [
        {
          id: `blk-${Date.now()}-1`,
          type: 'h1',
          content: newLessonTitle,
        },
        {
          id: `blk-${Date.now()}-2`,
          type: 'paragraph',
          content: 'Enter comprehensive operational lesson notes here.',
        },
      ],
      takeawayCards: [
        {
          id: `tk-card-${Date.now()}`,
          heading: 'Key Takeaways',
          blocks: [
            {
              id: `tk-blk-${Date.now()}-1`,
              type: 'bullet',
              content: 'Key operational meteorology takeaway.',
              indent: 0,
              align: 'left',
            },
          ],
        },
      ],
      resources: [],
    };

    setModules((prev) =>
      prev.map((m) =>
        m.id === modId
          ? {
              ...m,
              isExpanded: true,
              lessonsCount: m.lessons.length + 1,
              lessons: [...m.lessons, newLes],
            }
          : m
      )
    );
    setEstimatedLessons((prev) => prev + 1);
    handleSelectLesson(modId, newLes);
    showToast(`Added Lesson to ${mod.code}`);
  };

  // Delete Lesson
  const handleDeleteLesson = (modId: string, lesId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const mod = modules.find((m) => m.id === modId);
    if (!mod || mod.lessons.length <= 1) {
      showToast('Module must have at least one lesson.');
      return;
    }
    setModules((prev) =>
      prev.map((m) =>
        m.id === modId
          ? {
              ...m,
              lessonsCount: m.lessons.length - 1,
              lessons: m.lessons.filter((l) => l.id !== lesId),
            }
          : m
      )
    );
    setEstimatedLessons((prev) => Math.max(1, prev - 1));
    if (activeLessonId === lesId) {
      const remaining = mod.lessons.filter((l) => l.id !== lesId);
      if (remaining.length > 0) {
        handleSelectLesson(modId, remaining[0]);
      }
    }
    showToast('Lesson deleted.');
  };

  // Rich text formatting state & action helper
  const handleFormatText = (command: 'bold' | 'italic' | 'underline' | 'insertUnorderedList' | 'insertOrderedList' | 'createLink' | 'insertImage' | 'code') => {
    if (command === 'createLink') {
      const url = prompt('Enter link URL (e.g. https://imd.gov.in):');
      if (url) {
        setLessonBody((prev) => `${prev}\n[Reference Link](${url})`);
        updateActiveLessonData('body', `${lessonBody}\n[Reference Link](${url})`);
        showToast('Link inserted.');
      }
      return;
    }
    if (command === 'insertImage') {
      const url = prompt('Enter image URL:');
      if (url) {
        setLessonBody((prev) => `${prev}\n![Diagram](${url})`);
        updateActiveLessonData('body', `${lessonBody}\n![Diagram](${url})`);
        showToast('Image inserted.');
      }
      return;
    }
    if (command === 'bold') {
      setLessonBody((prev) => `${prev} **emphasized**`);
      updateActiveLessonData('body', `${lessonBody} **emphasized**`);
      showToast('Bold formatting applied.');
    } else if (command === 'italic') {
      setLessonBody((prev) => `${prev} *italicized*`);
      updateActiveLessonData('body', `${lessonBody} *italicized*`);
      showToast('Italic formatting applied.');
    } else if (command === 'underline') {
      setLessonBody((prev) => `${prev} <u>underlined</u>`);
      updateActiveLessonData('body', `${lessonBody} <u>underlined</u>`);
      showToast('Underline formatting applied.');
    } else if (command === 'insertUnorderedList') {
      setLessonBody((prev) => `${prev}\n• Primary synoptic observation\n• Radar Doppler validation`);
      updateActiveLessonData('body', `${lessonBody}\n• Primary synoptic observation\n• Radar Doppler validation`);
      showToast('Bullet list added.');
    } else if (command === 'insertOrderedList') {
      setLessonBody((prev) => `${prev}\n1. Identify vortex center\n2. Calculate central pressure fall`);
      updateActiveLessonData('body', `${lessonBody}\n1. Identify vortex center\n2. Calculate central pressure fall`);
      showToast('Numbered list added.');
    } else if (command === 'code') {
      setLessonBody((prev) => `${prev}\n\`\`\`\n// NWP Algorithm\nconst T_Number = calculateDvorakMetric(CDO);\n\`\`\``);
      updateActiveLessonData('body', `${lessonBody}\n\`\`\`\n// NWP Algorithm\nconst T_Number = calculateDvorakMetric(CDO);\n\`\`\``);
      showToast('Code block added.');
    }
  };

  // Build shared course payload from current wizard state
  const buildCoursePayload = (targetStatus: 'Active' | 'Draft' | 'Inactive'): TrainerCourse => {
    const courseIdToUse = activeCourseId || initialCourse?.id;
    return {
      id: courseIdToUse || `tc-${Date.now()}`,
      code: initialCourse?.code || `MET-${Math.floor(100 + Math.random() * 900)}`,
      title: courseTitle,
      category: courseCategory,
      enrolled: initialCourse?.enrolled || 0,
      completed: initialCourse?.completed || 0,
      completionRate: initialCourse?.completionRate || (targetStatus === 'Active' ? 100 : 45),
      rating: initialCourse?.rating || 5.0,
      status: targetStatus,
      lastUpdated: 'Just now',
      description: shortDescription,
      level: courseLevel,
      duration: durationHours,
      modulesCount: modules.length,
      modules: modules.map((m) => ({
        id: m.id,
        title: `${m.code}: ${m.title}`,
        description: `Comprehensive operational curriculum module covering ${m.title}.`,
        duration: '4 hrs',
        status: targetStatus === 'Active' ? 'Published' : 'Draft',
        lessons: m.lessons.map((l) => ({
          id: l.id,
          title: l.title,
          type: (l.type === 'presentation' ? 'presentation' : l.type === 'quiz' ? 'quiz' : l.type === 'video' ? 'video' : 'document') as any,
          duration: l.duration,
          contentHeading: l.contentHeading || l.title,
          contentBody: l.contentBody || '',
          blocks: l.blocks || [],
          keyTakeaways: l.keyTakeaways || [],
          takeawaysItems: l.takeawaysItems || [],
          takeawayCards: l.takeawayCards || [],
          quizConfig: l.quizConfig,
          resources: l.resources || [],
          videoUrl: l.videoUrl,
          presentationUrl: l.presentationUrl,
          presentationFileName: l.presentationFileName,
          documentUrl: l.documentUrl,
          documentFileName: l.documentFileName,
        })),
      })),
    };
  };

  // Centralized Save Course Editor Action (keeps user in editor)
  const handleSaveCourseEditor = async () => {
    if (saveStatus === 'saving' || publishingStatus !== null) return;
    if (!courseTitle.trim()) {
      showToast('Course title is required.');
      return;
    }

    setSaveStatus('saving');
    try {
      const courseIdToUse = activeCourseId || initialCourse?.id;
      const finalCourseObj = buildCoursePayload(initialCourse?.status || 'Draft');

      if (courseIdToUse && onCourseUpdated) {
        const result = await onCourseUpdated(finalCourseObj);
        if (result && (result as any).id) {
          setActiveCourseId((result as any).id);
        }
      } else if (onCourseCreated) {
        const result = await onCourseCreated(finalCourseObj);
        if (result && (result as any).id) {
          setActiveCourseId((result as any).id);
        }
      }

      setSaveStatus('saved');
      showToast('All course editor changes saved successfully!');
      setTimeout(() => {
        setSaveStatus('idle');
      }, 3500);
    } catch (err) {
      console.error('Failed to save course changes:', err);
      setSaveStatus('failed');
      showToast('Failed to save course changes. You can retry.');
    }
  };

  // Save Final Course (Publish to Portal / Save as Draft Only) and navigate back
  const handlePublishCourse = async (status: 'Active' | 'Draft') => {
    if (publishingStatus !== null || saveStatus === 'saving') return;
    if (!courseTitle.trim()) {
      showToast('Please provide a course title.');
      return;
    }

    setPublishingStatus(status);
    try {
      const courseIdToUse = activeCourseId || initialCourse?.id;
      const finalCourseObj = buildCoursePayload(status);

      if (courseIdToUse && onCourseUpdated) {
        const result = await onCourseUpdated(finalCourseObj);
        if (result && (result as any).id) {
          setActiveCourseId((result as any).id);
        }
      } else if (onCourseCreated) {
        const result = await onCourseCreated(finalCourseObj);
        if (result && (result as any).id) {
          setActiveCourseId((result as any).id);
        }
      }

      showToast(
        status === 'Active'
          ? `Course "${courseTitle}" published successfully to the portal!`
          : `Course "${courseTitle}" saved as Draft.`
      );
      onPublishComplete?.(status);
    } catch (err) {
      console.error('Failed to finalize course:', err);
      showToast(
        status === 'Active'
          ? 'Failed to publish course. Please try again.'
          : 'Failed to save draft. Please try again.'
      );
    } finally {
      setPublishingStatus(null);
    }
  };

  return (
    <div className="w-full max-w-full xl:max-w-[1580px] 2xl:max-w-[1720px] mx-auto space-y-6 font-sans antialiased text-slate-900 animate-in fade-in duration-200">
      {/* Top Bar: Back & Breadcrumb + Page Title + Stepper */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-2 border-b border-slate-200/80">
        <div className="flex items-start sm:items-center gap-3">
          {/* Back button */}
          <button
            type="button"
            onClick={() => {
              if (currentStep === 1) onCancel();
              else if (currentStep === 2) setCurrentStep(1);
              else setCurrentStep(2);
            }}
            className="w-9 h-9 rounded-xl bg-white border border-slate-200/90 shadow-2xs hover:bg-slate-50 flex items-center justify-center text-slate-600 hover:text-slate-900 transition-all cursor-pointer shrink-0 mt-0.5 sm:mt-0"
            title="Go back"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>

          <div>
            {/* Breadcrumb matching image */}
            <div className="flex items-center gap-1.5 text-xs text-slate-400 font-medium select-none mb-0.5">
              <span className="hover:text-slate-600 cursor-pointer" onClick={onCancel}>
                Courses
              </span>
              <span>›</span>
              {currentStep === 1 ? (
                <span className="text-slate-700 font-semibold">Create New Course</span>
              ) : currentStep === 2 ? (
                <>
                  <span
                    className="hover:text-slate-600 cursor-pointer truncate max-w-[200px]"
                    onClick={() => setCurrentStep(1)}
                  >
                    {courseTitle}
                  </span>
                  <span>›</span>
                  <span className="text-slate-700 font-semibold">Course Structure</span>
                </>
              ) : (
                <>
                  <span
                    className="hover:text-slate-600 cursor-pointer truncate max-w-[200px]"
                    onClick={() => setCurrentStep(1)}
                  >
                    {courseTitle}
                  </span>
                  <span>›</span>
                  <span className="text-slate-700 font-semibold">Review & Publish</span>
                </>
              )}
            </div>

            {/* Title & subtitle */}
            <h1 className="text-xl sm:text-2xl lg:text-[26px] font-bold text-slate-900 tracking-tight leading-tight">
              {currentStep === 1 && 'Create New Course'}
              {currentStep === 2 && 'Add Course Content'}
              {currentStep === 3 && 'Review & Publish Course'}
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 mt-0.5 font-normal">
              {currentStep === 1 &&
                'Design and publish a training course for IMD capacity building.'}
              {currentStep === 2 && 'Build modules, add lessons and learning materials.'}
              {currentStep === 3 &&
                'Verify curriculum structure, target audience, and publish live to portal.'}
            </p>
          </div>
        </div>

        {/* Stepper matching screenshot */}
        <div className="flex items-center gap-2 sm:gap-3 bg-white px-3 sm:px-4 py-2 rounded-2xl border border-slate-200/90 shadow-2xs self-start md:self-auto overflow-x-auto max-w-full">
          {/* Step 1 Pill */}
          <button
            type="button"
            onClick={() => setCurrentStep(1)}
            className="flex items-center gap-2 cursor-pointer text-xs select-none"
          >
            <span
              className={`w-6 h-6 rounded-full flex items-center justify-center font-bold text-xs shrink-0 transition-all ${
                currentStep === 1
                  ? 'bg-blue-600 text-white shadow-xs'
                  : currentStep > 1
                  ? 'bg-blue-600 text-white'
                  : 'bg-slate-100 text-slate-400'
              }`}
            >
              {currentStep > 1 ? <Check className="w-3.5 h-3.5 stroke-[2.5]" /> : '1'}
            </span>
            <span
              className={`font-semibold whitespace-nowrap ${
                currentStep === 1 ? 'text-blue-600' : 'text-slate-700'
              }`}
            >
              Basic Details
            </span>
          </button>

          <span className="text-slate-200">›</span>

          {/* Step 2 Pill */}
          <button
            type="button"
            onClick={() => setCurrentStep(2)}
            className="flex items-center gap-2 cursor-pointer text-xs select-none"
          >
            <span
              className={`w-6 h-6 rounded-full flex items-center justify-center font-bold text-xs shrink-0 transition-all ${
                currentStep === 2
                  ? 'bg-blue-600 text-white shadow-xs'
                  : currentStep > 2
                  ? 'bg-blue-600 text-white'
                  : 'bg-slate-100 text-slate-400'
              }`}
            >
              {currentStep > 2 ? <Check className="w-3.5 h-3.5 stroke-[2.5]" /> : '2'}
            </span>
            <span
              className={`font-semibold whitespace-nowrap ${
                currentStep === 2
                  ? 'text-blue-600'
                  : currentStep > 2
                  ? 'text-slate-700'
                  : 'text-slate-400'
              }`}
            >
              Course Structure
            </span>
          </button>

          <span className="text-slate-200">›</span>

          {/* Step 3 Pill */}
          <button
            type="button"
            onClick={() => setCurrentStep(3)}
            className="flex items-center gap-2 cursor-pointer text-xs select-none"
          >
            <span
              className={`w-6 h-6 rounded-full flex items-center justify-center font-bold text-xs shrink-0 transition-all ${
                currentStep === 3
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'bg-slate-100 text-slate-400'
              }`}
            >
              3
            </span>
            <span
              className={`font-semibold whitespace-nowrap ${
                currentStep === 3 ? 'text-blue-600' : 'text-slate-400'
              }`}
            >
              Review & Publish
            </span>
          </button>
        </div>
      </div>

      {/* STEP 1: BASIC DETAILS (SCREEN 1 in image_19f552a6.png) */}
      {currentStep === 1 && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Left Column: Course Information (lg:col-span-7) */}
            <div className="lg:col-span-7 bg-white p-6 sm:p-7 rounded-2xl border border-slate-200/90 shadow-2xs space-y-5">
              <h2 className="text-base font-bold text-slate-900 tracking-tight">
                Course Information
              </h2>

              {/* Course Title */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Course Title <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  value={courseTitle}
                  onChange={(e) => setCourseTitle(e.target.value)}
                  placeholder="e.g. Cyclone Track Analysis & Dvorak Technique"
                  className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-lg text-slate-900 text-sm placeholder:text-slate-400 focus:outline-hidden focus:ring-2 focus:ring-blue-600/30 focus:border-blue-600 transition-all shadow-xs font-medium"
                />
              </div>

              {/* Category, Level, Language in a 3-column row */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                {/* Category */}
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Category <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <select
                      value={courseCategory}
                      onChange={(e) => setCourseCategory(e.target.value)}
                      className="w-full pl-9 pr-8 py-2.5 bg-white border border-slate-300 rounded-lg text-xs sm:text-sm text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-blue-600/30 focus:border-blue-600 transition-all shadow-xs appearance-none cursor-pointer font-medium"
                    >
                      <option value="Meteorology">Meteorology</option>
                      <option value="Tropical Meteorology">Tropical Meteorology</option>
                      <option value="Observational Met">Observational Met</option>
                      <option value="Synoptic Meteorology">Synoptic Meteorology</option>
                      <option value="Remote Sensing">Remote Sensing</option>
                      <option value="Aviation Met">Aviation Met</option>
                    </select>
                    <Globe className="w-4 h-4 text-blue-600 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <ChevronDown className="w-4 h-4 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
                </div>

                {/* Level */}
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Level <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <select
                      value={courseLevel}
                      onChange={(e) => setCourseLevel(e.target.value as any)}
                      className="w-full pl-9 pr-8 py-2.5 bg-white border border-slate-300 rounded-lg text-xs sm:text-sm text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-blue-600/30 focus:border-blue-600 transition-all shadow-xs appearance-none cursor-pointer font-medium"
                    >
                      <option value="Beginner">Beginner</option>
                      <option value="Intermediate">Intermediate</option>
                      <option value="Advanced">Advanced</option>
                    </select>
                    <BarChart2 className="w-4 h-4 text-blue-600 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <ChevronDown className="w-4 h-4 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
                </div>

                {/* Language */}
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Language <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <select
                      value={courseLanguage}
                      onChange={(e) => setCourseLanguage(e.target.value)}
                      className="w-full pl-9 pr-8 py-2.5 bg-white border border-slate-300 rounded-lg text-xs sm:text-sm text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-blue-600/30 focus:border-blue-600 transition-all shadow-xs appearance-none cursor-pointer font-medium"
                    >
                      <option value="English">English</option>
                      <option value="Hindi">Hindi</option>
                      <option value="Bilingual (EN & HI)">Bilingual (EN & HI)</option>
                    </select>
                    <Globe className="w-4 h-4 text-blue-600 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <ChevronDown className="w-4 h-4 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
                </div>
              </div>

              {/* Short Description */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Short Description <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <textarea
                    rows={3}
                    maxLength={250}
                    value={shortDescription}
                    onChange={(e) => setShortDescription(e.target.value)}
                    placeholder="Provide a concise curriculum summary..."
                    className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-lg text-slate-900 text-sm placeholder:text-slate-400 focus:outline-hidden focus:ring-2 focus:ring-blue-600/30 focus:border-blue-600 transition-all shadow-xs resize-none"
                  />
                  <span className="absolute right-3 bottom-2.5 text-[11px] text-slate-400 font-medium select-none">
                    {shortDescription.length} / 250
                  </span>
                </div>
              </div>

              {/* Learning Objectives with checkmarks matching image */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Learning Objectives <span className="text-rose-500">*</span>
                </label>
                <div className="border border-slate-200/90 rounded-xl bg-white shadow-2xs divide-y divide-slate-100 overflow-hidden mb-3">
                  {learningObjectives.map((obj, idx) => (
                    <div
                      key={idx}
                      className="p-3 sm:px-4 flex items-center justify-between gap-3 text-xs sm:text-sm text-slate-800 group hover:bg-slate-50/60 transition-colors"
                    >
                      <div className="flex items-center gap-2.5">
                        <span className="w-5 h-5 rounded-md bg-blue-600 text-white flex items-center justify-center shrink-0 shadow-2xs">
                          <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                        </span>
                        <span className="font-medium text-slate-800">{obj}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setLearningObjectives((prev) => prev.filter((_, i) => i !== idx))
                        }
                        className="text-slate-300 hover:text-rose-600 p-1 rounded-md transition-colors opacity-0 group-hover:opacity-100 cursor-pointer"
                        title="Remove objective"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>

                {isAddingObjective ? (
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      autoFocus
                      value={newObjective}
                      onChange={(e) => setNewObjective(e.target.value)}
                      placeholder="Add learning objective..."
                      onKeyDown={(e) => e.key === 'Enter' && handleAddObjective()}
                      className="flex-1 px-3.5 py-2 bg-white border border-slate-300 rounded-lg text-xs sm:text-sm text-slate-900 focus:outline-hidden focus:border-blue-600 shadow-2xs"
                    />
                    <button
                      type="button"
                      onClick={handleAddObjective}
                      className="px-3.5 py-2 bg-blue-600 text-white rounded-lg text-xs font-semibold hover:bg-blue-700 cursor-pointer shadow-xs"
                    >
                      Add
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsAddingObjective(false)}
                      className="px-3 py-2 bg-slate-100 text-slate-600 rounded-lg text-xs font-semibold hover:bg-slate-200 cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setIsAddingObjective(true)}
                    className="text-xs font-semibold text-blue-600 hover:text-blue-700 flex items-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Objective</span>
                  </button>
                )}
              </div>
            </div>

            {/* Right Column: Course Thumbnail & Details (lg:col-span-5) */}
            <div className="lg:col-span-5 space-y-6">
              {/* Course Thumbnail Card */}
              <div className="bg-white p-6 rounded-2xl border border-slate-200/90 shadow-2xs space-y-4">
                <h2 className="text-base font-bold text-slate-900 tracking-tight">
                  Course Thumbnail <span className="text-rose-500">*</span>
                </h2>

                {/* Thumbnail Preview Banner */}
                <div className="relative w-full aspect-16/9 rounded-xl overflow-hidden bg-slate-900 border border-slate-200/90 shadow-2xs group">
                  <img
                    src={thumbnailUrl}
                    alt="Course Thumbnail"
                    className="w-full h-full object-cover group-hover:scale-102 transition-transform duration-500"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-slate-900/40 via-transparent to-transparent pointer-events-none" />
                </div>

                {/* Upload & Remove buttons */}
                <div className="flex items-center gap-3">
                  <label className="flex-1 py-2.5 px-4 bg-white border border-slate-200/90 hover:bg-slate-50 text-slate-700 rounded-xl text-xs font-semibold transition-colors flex items-center justify-center gap-2 cursor-pointer shadow-2xs">
                    <Upload className="w-4 h-4 text-blue-600" />
                    <span>Upload Image</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        if (e.target.files && e.target.files[0]) {
                          const url = URL.createObjectURL(e.target.files[0]);
                          setThumbnailUrl(url);
                          showToast('Thumbnail artwork updated.');
                        }
                      }}
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setThumbnailUrl('/assets/aistudio/Screenshot_2026-10-19_204608_6bbe42ed.png');
                      showToast('Thumbnail reset to default.');
                    }}
                    className="py-2.5 px-4 bg-white border border-slate-200/90 hover:bg-rose-50 hover:text-rose-600 text-slate-700 rounded-xl text-xs font-semibold transition-colors flex items-center justify-center gap-2 cursor-pointer shadow-2xs"
                  >
                    <Trash2 className="w-4 h-4" />
                    <span>Remove</span>
                  </button>
                </div>
                <p className="text-[11px] text-slate-400">
                  Recommended: 16:9 ratio (1280 × 720), JPG or PNG (max 5 MB)
                </p>
              </div>

              {/* Course Details Card (Duration, Modules, Lessons, Tags) */}
              <div className="bg-white p-6 rounded-2xl border border-slate-200/90 shadow-2xs space-y-4">
                <h2 className="text-base font-bold text-slate-900 tracking-tight">
                  Course Details
                </h2>

                {/* Metrics 3-Col row - Editable inputs matching visual design */}
                <div className="grid grid-cols-3 gap-3">
                  {/* Duration */}
                  <div className="p-3 bg-slate-50/70 rounded-xl border border-slate-100 flex items-start gap-2.5 focus-within:ring-2 focus-within:ring-blue-500/20 focus-within:border-blue-400 transition-all">
                    <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center shrink-0 mt-0.5">
                      <Clock className="w-4 h-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <label htmlFor="duration-input" className="text-[10.5px] font-medium text-slate-400 block leading-tight cursor-pointer">
                        Duration *
                      </label>
                      <input
                        id="duration-input"
                        type="text"
                        value={durationHours}
                        onChange={(e) => setDurationHours(e.target.value)}
                        placeholder="24 Hours"
                        className="w-full text-xs sm:text-sm font-bold text-slate-800 bg-transparent border-0 p-0 focus:outline-hidden focus:ring-0 truncate"
                      />
                    </div>
                  </div>

                  {/* Modules */}
                  <div className="p-3 bg-slate-50/70 rounded-xl border border-slate-100 flex items-start gap-2.5 focus-within:ring-2 focus-within:ring-indigo-500/20 focus-within:border-indigo-400 transition-all">
                    <div className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0 mt-0.5">
                      <Layers className="w-4 h-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <label htmlFor="modules-input" className="text-[10.5px] font-medium text-slate-400 block leading-tight cursor-pointer">
                        Modules *
                      </label>
                      <input
                        id="modules-input"
                        type="number"
                        min="1"
                        max="50"
                        value={modulesCount}
                        onChange={(e) => {
                          const val = parseInt(e.target.value) || 1;
                          setModulesCount(val);
                          setEstimatedLessons(val * 4);
                        }}
                        className="w-full text-xs sm:text-sm font-bold text-slate-800 bg-transparent border-0 p-0 focus:outline-hidden focus:ring-0"
                      />
                    </div>
                  </div>

                  {/* Estimated Lessons */}
                  <div className="p-3 bg-slate-50/70 rounded-xl border border-slate-100 flex items-start gap-2.5 focus-within:ring-2 focus-within:ring-emerald-500/20 focus-within:border-emerald-400 transition-all">
                    <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0 mt-0.5">
                      <BookOpen className="w-4 h-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <label htmlFor="lessons-input" className="text-[10.5px] font-medium text-slate-400 block leading-tight cursor-pointer">
                        Estimated Lessons
                      </label>
                      <input
                        id="lessons-input"
                        type="number"
                        min="1"
                        max="200"
                        value={estimatedLessons}
                        onChange={(e) => setEstimatedLessons(parseInt(e.target.value) || 1)}
                        className="w-full text-xs sm:text-sm font-bold text-slate-800 bg-transparent border-0 p-0 focus:outline-hidden focus:ring-0"
                      />
                    </div>
                  </div>
                </div>

                {/* Tags section matching image */}
                <div>
                  <span className="text-xs font-semibold text-slate-700 block mb-2">
                    • Tags
                  </span>
                  <div className="flex flex-wrap gap-2 items-center">
                    {tags.map((tag, idx) => (
                      <span
                        key={idx}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium bg-blue-50 text-blue-700 border border-blue-100"
                      >
                        <span>{tag}</span>
                        <button
                          type="button"
                          onClick={() => handleRemoveTag(tag)}
                          className="text-blue-400 hover:text-blue-700 cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    ))}

                    {isAddingTag ? (
                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          autoFocus
                          value={newTagInput}
                          onChange={(e) => setNewTagInput(e.target.value)}
                          placeholder="Tag name"
                          onKeyDown={(e) => e.key === 'Enter' && handleAddTag()}
                          className="px-2.5 py-1 bg-white border border-slate-300 rounded-full text-xs text-slate-800 w-24 focus:outline-hidden focus:border-blue-600"
                        />
                        <button
                          type="button"
                          onClick={handleAddTag}
                          className="px-2 py-1 bg-blue-600 text-white rounded-full text-xs font-medium"
                        >
                          Add
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setIsAddingTag(true)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-medium text-blue-600 bg-white border border-blue-200 hover:bg-blue-50 cursor-pointer transition-colors"
                      >
                        <Plus className="w-3 h-3" />
                        <span>Add Tag</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Bottom Action Bar */}
          <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-200/80">
            <button
              type="button"
              onClick={() => handlePublishCourse('Draft')}
              disabled={publishingStatus !== null || saveStatus === 'saving'}
              className={`px-5 py-2.5 bg-white border border-slate-200/90 text-slate-700 rounded-xl text-xs sm:text-sm font-semibold transition-all shadow-xs flex items-center gap-2 ${
                publishingStatus !== null || saveStatus === 'saving'
                  ? 'opacity-65 cursor-not-allowed'
                  : 'hover:bg-slate-50 cursor-pointer'
              }`}
            >
              {publishingStatus === 'Draft' ? (
                <>
                  <Loader2 className="w-4 h-4 text-slate-600 animate-spin" />
                  <span>Saving as Draft...</span>
                </>
              ) : (
                <span>Save as Draft</span>
              )}
            </button>
            <button
              type="button"
              onClick={() => {
                if (!courseTitle.trim()) {
                  showToast('Please provide a course title.');
                  return;
                }
                setCurrentStep(2);
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="px-6 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs sm:text-sm font-semibold transition-all shadow-sm flex items-center gap-2 cursor-pointer"
            >
              <span>Next: Course Structure</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* STEP 2: COURSE STRUCTURE (SCREEN 2 in image_19f552a6.png) */}
      {currentStep === 2 && (
        <div className="space-y-6">
          {/* 2-Column Dynamic Collapsible Layout (Course Structure on Left, Lesson Details + Resources on Main) */}
          <div className="flex flex-col lg:flex-row gap-6 items-start transition-all duration-300">
            {/* Left Column: Course Structure (Collapsible panel with smooth width animation) */}
            <div
              className={`transition-all duration-300 ease-in-out shrink-0 ${
                isStructureCollapsed
                  ? 'w-full lg:w-16 bg-white p-3 rounded-2xl border border-slate-200/90 shadow-2xs flex lg:flex-col items-center justify-between lg:justify-start gap-4'
                  : 'w-full lg:w-[360px] xl:w-[400px] bg-white p-5 rounded-2xl border border-slate-200/90 shadow-2xs space-y-4'
              }`}
            >
              {isStructureCollapsed ? (
                /* Collapsed compact view */
                <>
                  <div className="flex lg:flex-col items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setIsStructureCollapsed(false)}
                      className="p-2.5 rounded-xl bg-blue-50 text-blue-600 hover:bg-blue-100 transition-colors cursor-pointer shadow-2xs"
                      title="Expand Course Structure Panel"
                    >
                      <PanelLeftOpen className="w-5 h-5" />
                    </button>
                    <span className="text-[11px] font-bold text-slate-500 [writing-mode:vertical-lr] hidden lg:block rotate-180 uppercase tracking-wider py-2">
                      Course Structure
                    </span>
                  </div>
                  <div className="text-xs font-semibold text-slate-500 bg-slate-50 px-2.5 py-1 rounded-lg border border-slate-200/80">
                    {modules.length} M
                  </div>
                </>
              ) : (
                /* Expanded complete course structure */
                <>
                  <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                    <div>
                      <h2 className="text-sm font-bold text-slate-900 tracking-tight">
                        Course Structure
                      </h2>
                      <p className="text-xs text-slate-400 mt-0.5">
                        {modules.length} Modules · {modules.reduce((acc, m) => acc + m.lessonsCount, 0)}{' '}
                        Lessons
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setIsAddingModule(true)}
                        className="px-2.5 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-semibold flex items-center gap-1 shadow-2xs cursor-pointer transition-colors"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add Module</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setIsStructureCollapsed(true)}
                        className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                        title="Collapse Course Structure Panel"
                      >
                        <PanelLeftClose className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {/* Add Module Prompt */}
                  {isAddingModule && (
                    <div className="p-3 bg-blue-50/50 border border-blue-200/80 rounded-xl space-y-2">
                      <span className="text-xs font-semibold text-blue-900 block">
                        Create New Curriculum Module
                      </span>
                      <input
                        type="text"
                        autoFocus
                        value={newModuleTitle}
                        onChange={(e) => setNewModuleTitle(e.target.value)}
                        placeholder="e.g. Radar Analysis & Interpretation"
                        onKeyDown={(e) => e.key === 'Enter' && handleCreateModule()}
                        className="w-full px-3 py-1.5 bg-white border border-blue-300 rounded-lg text-xs text-slate-900 focus:outline-hidden"
                      />
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setIsAddingModule(false)}
                          className="px-2.5 py-1 text-xs text-slate-600 hover:text-slate-800 cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={handleCreateModule}
                          className="px-3 py-1 bg-blue-600 text-white rounded-lg text-xs font-semibold hover:bg-blue-700 cursor-pointer"
                        >
                          Create
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Module List */}
                  <div className="space-y-2 max-h-[calc(100vh-320px)] overflow-y-auto pr-1">
                    {modules.map((mod) => {
                      const isModActive = mod.id === activeModuleId;
                      const isExpanded = mod.isExpanded;

                      return (
                        <div
                          key={mod.id}
                          className="rounded-xl border border-slate-200/90 overflow-hidden shadow-2xs"
                        >
                          {/* Module Header Bar */}
                          <div
                            onClick={() => {
                              setActiveModuleId(mod.id);
                              if (mod.lessons.length > 0) {
                                handleSelectLesson(mod.id, mod.lessons[0]);
                              }
                            }}
                            className={`px-3 py-2.5 flex items-center justify-between text-xs font-bold transition-all cursor-pointer ${
                              isModActive
                                ? 'bg-blue-600 text-white'
                                : 'bg-white hover:bg-slate-50 text-slate-900'
                            }`}
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <GripVertical className="w-3.5 h-3.5 opacity-50 shrink-0" />
                              <span
                                className={`px-1.5 py-0.5 rounded text-[11px] font-bold ${
                                  isModActive ? 'bg-white text-blue-600' : 'bg-slate-100 text-slate-600'
                                }`}
                              >
                                {mod.code}
                              </span>
                              <span className="truncate">{mod.title}</span>
                            </div>

                            <div className="flex items-center gap-1.5 shrink-0 ml-2">
                              <span
                                className={`text-[11px] font-medium ${
                                  isModActive ? 'text-white/80' : 'text-slate-400'
                                }`}
                              >
                                {mod.lessons.length} Lessons
                              </span>

                              <button
                                type="button"
                                onClick={(e) => handleAddLessonToModule(mod.id, e)}
                                className={`px-1.5 py-0.5 rounded text-[10px] font-semibold flex items-center gap-0.5 transition-colors ${
                                  isModActive
                                    ? 'bg-blue-500 text-white hover:bg-blue-400'
                                    : 'bg-blue-50 text-blue-600 hover:bg-blue-100'
                                }`}
                                title="Add Lesson to Module"
                              >
                                <Plus className="w-2.5 h-2.5" />
                                <span>Add</span>
                              </button>

                              <button
                                type="button"
                                onClick={(e) => handleDeleteModule(mod.id, e)}
                                className={`p-1 rounded transition-colors ${
                                  isModActive
                                    ? 'text-white/80 hover:text-white hover:bg-blue-700'
                                    : 'text-slate-400 hover:text-rose-600'
                                }`}
                                title="Delete Module"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>

                              <button
                                type="button"
                                onClick={(e) => handleToggleModule(mod.id, e)}
                                className={`p-0.5 rounded transition-transform ${
                                  isExpanded ? 'rotate-180' : ''
                                }`}
                              >
                                <ChevronDown className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>

                          {/* Lessons inside this module */}
                          {isExpanded && (
                            <div className="bg-slate-50/80 p-2 space-y-1.5 border-t border-slate-100">
                              {mod.lessons.map((les) => {
                                const isLesActive = les.id === activeLessonId;
                                return (
                                  <div
                                    key={les.id}
                                    onClick={() => handleSelectLesson(mod.id, les)}
                                    className={`p-2.5 rounded-lg flex items-center justify-between text-xs cursor-pointer transition-all ${
                                      isLesActive
                                        ? 'bg-blue-50 border border-blue-200 text-blue-700 font-semibold shadow-2xs'
                                        : 'bg-white border border-slate-200/80 hover:bg-slate-50 text-slate-700'
                                    }`}
                                  >
                                    <div className="flex items-center gap-2 min-w-0">
                                      {les.locked ? (
                                        <Lock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                      ) : isLesActive ? (
                                        <Play className="w-3.5 h-3.5 text-blue-600 fill-blue-600 shrink-0" />
                                      ) : (
                                        <FileText className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                      )}
                                      <span className="truncate font-medium">
                                        {les.num} {les.title}
                                      </span>
                                    </div>
                                    <div className="flex items-center gap-1.5 shrink-0">
                                      <button
                                        type="button"
                                        onClick={(e) => handleDeleteLesson(mod.id, les.id, e)}
                                        className="p-1 rounded text-slate-400 hover:text-rose-600 transition-colors"
                                        title="Delete Lesson"
                                      >
                                        <Trash2 className="w-3 h-3" />
                                      </button>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </>
              )}
            </div>

            {/* Main Lesson Details Editor: Automatically occupies the remaining full width */}
            <div className="flex-1 min-w-0 w-full space-y-6">
              {/* Lesson Details Card */}
              <div className="bg-white p-5 sm:p-6 rounded-2xl border border-slate-200/90 shadow-2xs space-y-5">
                <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                  <div>
                    <h2 className="text-sm font-bold text-slate-900 tracking-tight">
                      Lesson Details
                    </h2>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Configure lesson title, type-specific content, takeaways and materials.
                    </p>
                  </div>
                  <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-blue-50 text-blue-700 border border-blue-200">
                    {lessonType.toUpperCase()} LESSON
                  </span>
                </div>

                {/* 1. Lesson Title and 2. Lesson Type in a 2-column grid */}
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
                  {/* Lesson Title */}
                  <div className="sm:col-span-8">
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Lesson Title <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      value={lessonTitle}
                      onChange={(e) => {
                        setLessonTitle(e.target.value);
                        setModules((prev) =>
                          prev.map((m) =>
                            m.id === activeModuleId
                              ? {
                                  ...m,
                                  lessons: m.lessons.map((l) =>
                                    l.id === activeLessonId ? { ...l, title: e.target.value } : l
                                  ),
                                }
                              : m
                          )
                        );
                      }}
                      placeholder="e.g. Numerical models for track prediction"
                      className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-lg text-slate-900 text-sm focus:outline-hidden focus:ring-2 focus:ring-blue-600/30 focus:border-blue-600 transition-all font-medium"
                    />
                  </div>

                  {/* Lesson Type */}
                  <div className="sm:col-span-4">
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Lesson Type <span className="text-rose-500">*</span>
                    </label>
                    <div className="relative">
                      <select
                        value={lessonType}
                        onChange={(e) => {
                          const val = e.target.value as any;
                          setLessonType(val);
                          setModules((prev) =>
                            prev.map((m) =>
                              m.id === activeModuleId
                                ? {
                                    ...m,
                                    lessons: m.lessons.map((l) =>
                                      l.id === activeLessonId ? { ...l, type: val } : l
                                    ),
                                  }
                                : m
                            )
                          );
                        }}
                        className="w-full pl-8 pr-7 py-2.5 bg-white border border-slate-300 rounded-lg text-slate-900 text-xs font-semibold focus:outline-hidden focus:ring-2 focus:ring-blue-600/30 focus:border-blue-600 appearance-none transition-all cursor-pointer"
                      >
                        <option value="text">Text Lesson</option>
                        <option value="video">Video Lesson</option>
                        <option value="presentation">Presentation</option>
                        <option value="document">Document Lesson</option>
                        <option value="quiz">Interactive Quiz</option>
                      </select>
                      <FileText className="w-3.5 h-3.5 text-blue-600 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none" />
                    </div>
                  </div>
                </div>

                {/* 3. TYPE-SPECIFIC MEDIA SECTIONS (Video / Presentation / Document / Quiz) */}
                <div className="space-y-4 pt-1">
                  {lessonType === 'video' && (
                    <VideoLessonEditor
                      videoUrl={activeLesson?.videoUrl || 'https://www.w3schools.com/html/mov_bbb.mp4'}
                      videoDuration={activeLesson?.duration || '40 mins'}
                      onVideoChange={(url, duration) => {
                        setModules((prev) =>
                          prev.map((m) =>
                            m.id === activeModuleId
                              ? {
                                  ...m,
                                  lessons: m.lessons.map((l) =>
                                    l.id === activeLessonId
                                      ? { ...l, videoUrl: url, duration: duration || l.duration }
                                      : l
                                  ),
                                }
                              : m
                          )
                        );
                      }}
                      showToast={showToast}
                    />
                  )}

                  {lessonType === 'presentation' && (
                    <PresentationLessonEditor
                      presentationFileName={activeLesson?.presentationFileName || 'Synoptic_Flow_Lectures.pptx'}
                      presentationUrl={activeLesson?.presentationUrl}
                      slidesCount={12}
                      onPresentationChange={(fileName, url, count) => {
                        setModules((prev) =>
                          prev.map((m) =>
                            m.id === activeModuleId
                              ? {
                                  ...m,
                                  lessons: m.lessons.map((l) =>
                                    l.id === activeLessonId
                                      ? { ...l, presentationFileName: fileName, presentationUrl: url }
                                      : l
                                  ),
                                }
                              : m
                          )
                        );
                      }}
                      showToast={showToast}
                    />
                  )}

                  {lessonType === 'document' && (
                    <DocumentLessonEditor
                      documentName={activeLesson?.documentFileName || 'Standard_Operating_Procedure.pdf'}
                      documentUrl={activeLesson?.documentUrl}
                      fileSize="3.2 MB"
                      onDocumentChange={(fileName, url, size) => {
                        setModules((prev) =>
                          prev.map((m) =>
                            m.id === activeModuleId
                              ? {
                                  ...m,
                                  lessons: m.lessons.map((l) =>
                                    l.id === activeLessonId
                                      ? { ...l, documentFileName: fileName, documentUrl: url }
                                      : l
                                  ),
                                }
                              : m
                          )
                        );
                      }}
                      showToast={showToast}
                    />
                  )}

                  {lessonType === 'quiz' && (
                    <QuizLessonEditor
                      config={
                        activeLesson?.quizConfig || {
                          title: `${lessonTitle} Evaluation Quiz`,
                          instructions: 'Select the correct operational meteorological answers.',
                          passingMarks: 70,
                          timeLimitMins: 45,
                          randomize: true,
                          questions: [
                            {
                              id: `q-demo-1`,
                              type: 'mcq',
                              prompt: 'Which geopotential height level predominantly governs tropical storm steering flows?',
                              options: ['850 hPa', '700 hPa', '500 hPa', '200 hPa'],
                              correctAnswers: [2],
                              explanation: '500 hPa represents the deep-layer steering tropospheric centroid.',
                              marks: 5,
                            },
                            {
                              id: `q-demo-2`,
                              type: 'true_false',
                              prompt: 'Sea Surface Temperatures (SST) must be greater than 26.5°C for sustained cyclogenesis.',
                              options: ['True', 'False'],
                              correctAnswers: [0],
                              explanation: 'Empirical threshold established by Palmén and Gray.',
                              marks: 5,
                            },
                          ],
                        }
                      }
                      onChange={(newConfig) => {
                        setModules((prev) =>
                          prev.map((m) =>
                            m.id === activeModuleId
                              ? {
                                  ...m,
                                  lessons: m.lessons.map((l) =>
                                    l.id === activeLessonId ? { ...l, quizConfig: newConfig } : l
                                  ),
                                }
                              : m
                          )
                        );
                      }}
                      showToast={showToast}
                    />
                  )}
                </div>

                {/* 4. SHARED CONTENT EDITOR (Word-Style & Notion Blocks across all lesson types) */}
                <div className="space-y-2 pt-2 border-t border-slate-100">
                  <div className="flex items-center justify-between">
                    <label className="block text-xs font-semibold text-slate-700">
                      {lessonType === 'text'
                        ? 'Lesson Content Editor (Word-Style & Notion Blocks)'
                        : 'Supplementary Lesson Content & Educational Notes'}
                    </label>
                    <span className="text-[11px] text-slate-400">
                      Supports Word shortcuts (Ctrl+B, Ctrl+I, Ctrl+Z) & Draggable Blocks
                    </span>
                  </div>
                  <BlockRichEditor
                    blocks={
                      activeLesson?.blocks || [
                        {
                          id: `blk-${Date.now()}-h`,
                          type: 'h2',
                          content: lessonHeading || 'Curriculum Overview & Theory',
                        },
                        {
                          id: `blk-${Date.now()}-p`,
                          type: 'paragraph',
                          content:
                            lessonBody ||
                            'Numerical Weather Prediction (NWP) models estimate future cyclone tracks by solving governing equations of atmospheric motion.',
                        },
                      ]
                    }
                    onChange={(newBlocks) => {
                      setModules((prev) =>
                        prev.map((m) =>
                          m.id === activeModuleId
                            ? {
                                ...m,
                                lessons: m.lessons.map((l) =>
                                  l.id === activeLessonId ? { ...l, blocks: newBlocks } : l
                                ),
                              }
                            : m
                        )
                      );
                    }}
                    showToast={showToast}
                  />
                </div>

                {/* 5. ADD KEY TAKEAWAYS BUTTON & TAKEAWAY CARDS CONTAINER */}
                <div className="pt-3 border-t border-slate-100 space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="text-xs font-bold text-slate-800">
                        Operational Key Takeaways
                      </h3>
                      <p className="text-[11px] text-slate-400">
                        Add comprehensive takeaway cards with full rich-text block formatting.
                      </p>
                    </div>
                    {/* External "+ Add Key Takeaways" button */}
                    <button
                      type="button"
                      onClick={() => {
                        const newCard: TakeawayCard = {
                          id: `tk-card-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
                          heading: 'Key Takeaways & Operational Rules',
                          blocks: [
                            {
                              id: `tk-blk-${Date.now()}`,
                              type: 'paragraph',
                              content: 'Enter the operational rule or core lesson takeaway here.',
                              indent: 0,
                              align: 'left',
                              fontSize: '14px',
                            },
                          ],
                        };
                        const currentCards: TakeawayCard[] = activeLesson?.takeawayCards || [
                          {
                            id: `tk-card-init`,
                            heading: 'Key Takeaways',
                            blocks: (activeLesson?.keyTakeaways || [
                              'NWP multi-model consensus prediction beats any single deterministic run.',
                              'DWR Doppler radial velocity provides high-fidelity eyewall kinematics pre-landfall.',
                            ]).map((t, idx) => ({
                              id: `tk-b-${idx}`,
                              type: 'bullet' as const,
                              content: t,
                              indent: 0,
                              align: 'left' as const,
                            })),
                          },
                        ];
                        const nextCards = [...currentCards, newCard];
                        setModules((prev) =>
                          prev.map((m) =>
                            m.id === activeModuleId
                              ? {
                                  ...m,
                                  lessons: m.lessons.map((l) =>
                                    l.id === activeLessonId
                                      ? {
                                          ...l,
                                          takeawayCards: nextCards,
                                          keyTakeaways: nextCards.flatMap((c) =>
                                            c.blocks.map((b) => b.content)
                                          ),
                                        }
                                      : l
                                  ),
                                }
                              : m
                          )
                        );
                        showToast('New Key Takeaways card added.');
                      }}
                      className="px-3 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer shadow-2xs"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>+ Add Key Takeaways</span>
                    </button>
                  </div>

                  {/* Render Key Takeaways Cards */}
                  <KeyTakeawaysContainer
                    cards={
                      activeLesson?.takeawayCards || [
                        {
                          id: 'tk-card-default',
                          heading: 'Key Takeaways',
                          blocks: [
                            {
                              id: 'tk-b-1',
                              type: 'bullet',
                              content:
                                'NWP multi-model consensus prediction beats any single deterministic run.',
                              indent: 0,
                              align: 'left',
                            },
                            {
                              id: 'tk-b-2',
                              type: 'bullet',
                              content:
                                'DWR Doppler radial velocity provides high-fidelity eyewall kinematics pre-landfall.',
                              indent: 0,
                              align: 'left',
                            },
                          ],
                        },
                      ]
                    }
                    onChange={(newCards) => {
                      setModules((prev) =>
                        prev.map((m) =>
                          m.id === activeModuleId
                            ? {
                                ...m,
                                lessons: m.lessons.map((l) =>
                                  l.id === activeLessonId
                                    ? {
                                        ...l,
                                        takeawayCards: newCards,
                                        keyTakeaways: newCards.flatMap((c) =>
                                          c.blocks.map((b) => b.content)
                                        ),
                                      }
                                    : l
                                ),
                              }
                            : m
                        )
                      );
                    }}
                    showToast={showToast}
                  />
                </div>
              </div>

              {/* 6. Lesson Resources Panel (Positioned DIRECTLY below Lesson Details as requested) */}
              <LessonResourcesPanel
                resources={
                  (activeLesson?.resources || []).map((r) => ({
                    id: r.id,
                    name: r.name,
                    type: r.type as any,
                    size: r.size,
                  }))
                }
                lessonType={lessonType}
                onChange={(newRes) => {
                  setModules((prev) =>
                    prev.map((m) =>
                      m.id === activeModuleId
                        ? {
                            ...m,
                            lessons: m.lessons.map((l) =>
                              l.id === activeLessonId
                                ? {
                                    ...l,
                                    resources: newRes.map((nr) => ({
                                      id: nr.id,
                                      name: nr.name,
                                      type: nr.type === 'ppt' ? 'ppt' : nr.type === 'xls' ? 'xls' : 'pdf',
                                      size: nr.size,
                                    })),
                                  }
                                : l
                            ),
                          }
                        : m
                    )
                  );
                }}
                showToast={showToast}
              />
            </div>
          </div>

          {/* Bottom Action Bar */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-4 border-t border-slate-200/80">
            {/* Left: Back to Basic Details button */}
            <button
              type="button"
              onClick={() => {
                setCurrentStep(1);
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="px-4 py-2.5 bg-white border border-slate-200/90 hover:bg-slate-50 text-slate-700 rounded-xl text-xs sm:text-sm font-semibold transition-all shadow-xs cursor-pointer flex items-center gap-2 self-start sm:self-auto"
            >
              <ArrowLeft className="w-4 h-4 text-slate-500" />
              <span>Back to Details</span>
            </button>

            {/* Right Group: Save Button + Status Indicator, Preview, Next */}
            <div className="flex items-center gap-3 self-end sm:self-auto flex-wrap sm:flex-nowrap justify-end">
              {/* Save Status Notification Badge */}
              {saveStatus === 'saved' && (
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-semibold rounded-lg animate-in fade-in">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Saved</span>
                </span>
              )}
              {saveStatus === 'failed' && (
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold rounded-lg animate-in fade-in">
                  <AlertCircle className="w-3.5 h-3.5 text-rose-600" />
                  <span>Save Failed</span>
                </span>
              )}

              {/* Dedicated Centralized Save Button */}
              <button
                type="button"
                onClick={handleSaveCourseEditor}
                disabled={saveStatus === 'saving'}
                className={`px-4 sm:px-5 py-2.5 rounded-xl text-xs sm:text-sm font-semibold transition-all shadow-xs flex items-center gap-2 cursor-pointer ${
                  saveStatus === 'saving'
                    ? 'bg-slate-100 text-slate-400 border border-slate-200 cursor-not-allowed'
                    : 'bg-white border border-slate-300 hover:border-slate-400 hover:bg-slate-50 text-slate-800'
                }`}
                title="Save all basic details, modules, lessons, content blocks, takeaways, and resources to the database"
              >
                {saveStatus === 'saving' ? (
                  <>
                    <Loader2 className="w-4 h-4 text-blue-600 animate-spin" />
                    <span>Saving...</span>
                  </>
                ) : (
                  <>
                    <Save className="w-4 h-4 text-slate-600" />
                    <span>Save</span>
                  </>
                )}
              </button>

              {/* Preview Button */}
              <button
                type="button"
                onClick={() => {
                  const mIdx = modules.findIndex((m) => m.id === activeModuleId);
                  const lIdx =
                    mIdx !== -1
                      ? modules[mIdx].lessons.findIndex((l) => l.id === activeLessonId)
                      : 0;
                  setPreviewModuleIdx(mIdx !== -1 ? mIdx : 0);
                  setPreviewLessonIdx(lIdx !== -1 ? lIdx : 0);
                  setIsPreviewOpen(true);
                }}
                className="px-4 sm:px-5 py-2.5 bg-white border border-slate-200/90 hover:bg-slate-50 text-slate-700 rounded-xl text-xs sm:text-sm font-semibold transition-all shadow-xs cursor-pointer flex items-center gap-2"
              >
                <Eye className="w-4 h-4 text-slate-500" />
                <span>Preview</span>
              </button>

              {/* Next: Review & Publish Button */}
              <button
                type="button"
                onClick={() => {
                  setCurrentStep(3);
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className="px-5 sm:px-6 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs sm:text-sm font-semibold transition-all shadow-sm flex items-center gap-2 cursor-pointer"
              >
                <span>Next: Review & Publish</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* STEP 3: REVIEW & PUBLISH */}
      {currentStep === 3 && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Left 8 Cols: Comprehensive Course Summary */}
            <div className="lg:col-span-8 space-y-6">
              {/* Course Overview Banner Card */}
              <div className="bg-white p-6 rounded-2xl border border-slate-200/90 shadow-2xs space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center gap-5">
                  <div className="w-full sm:w-48 aspect-16/9 rounded-xl overflow-hidden bg-slate-900 shrink-0 border border-slate-100 shadow-2xs">
                    <img
                      src={thumbnailUrl}
                      alt={courseTitle}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-100">
                        {courseCategory}
                      </span>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-100">
                        {courseLevel}
                      </span>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700">
                        {courseLanguage}
                      </span>
                    </div>
                    <h2 className="text-lg font-bold text-slate-900 leading-snug">
                      {courseTitle}
                    </h2>
                    <p className="text-xs text-slate-500 leading-relaxed">
                      {shortDescription}
                    </p>
                  </div>
                </div>

                {/* Metrics bar */}
                <div className="grid grid-cols-3 gap-3 pt-3 border-t border-slate-100 text-xs">
                  <div>
                    <span className="text-[11px] text-slate-400 block">Estimated Hours</span>
                    <strong className="text-slate-800 text-sm font-semibold">{durationHours}</strong>
                  </div>
                  <div>
                    <span className="text-[11px] text-slate-400 block">Curriculum Depth</span>
                    <strong className="text-slate-800 text-sm font-semibold">{modules.length} Modules</strong>
                  </div>
                  <div>
                    <span className="text-[11px] text-slate-400 block">Lessons Count</span>
                    <strong className="text-slate-800 text-sm font-semibold">
                      {modules.reduce((acc, m) => acc + m.lessonsCount, 0)} Total Lessons
                    </strong>
                  </div>
                </div>
              </div>

              {/* Modules Breakdown Summary */}
              <div className="bg-white p-6 rounded-2xl border border-slate-200/90 shadow-2xs space-y-4">
                <h3 className="text-sm font-bold text-slate-900">
                  Curriculum Structure Summary
                </h3>
                <div className="divide-y divide-slate-100 border border-slate-200/80 rounded-xl overflow-hidden">
                  {modules.map((m, idx) => (
                    <div key={m.id} className="p-3.5 flex items-center justify-between text-xs">
                      <div className="flex items-center gap-2.5">
                        <span className="w-6 h-6 rounded-md bg-slate-100 text-slate-700 font-bold flex items-center justify-center text-[10px]">
                          {m.code}
                        </span>
                        <div>
                          <p className="font-semibold text-slate-800">{m.title}</p>
                          <p className="text-[11px] text-slate-400">{m.lessons.map(l => l.title).slice(0, 2).join(' · ')}</p>
                        </div>
                      </div>
                      <span className="px-2.5 py-1 bg-slate-50 text-slate-600 font-medium rounded-full text-[11px]">
                        {m.lessonsCount} lessons
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Right 4 Cols: Publishing Settings & Deploy */}
            <div className="lg:col-span-4 space-y-6">
              <div className="bg-white p-6 rounded-2xl border border-slate-200/90 shadow-2xs space-y-4">
                <h3 className="text-sm font-bold text-slate-900">
                  Publishing & Cadre Access
                </h3>

                <div className="space-y-3 text-xs">
                  <div className="p-3 bg-slate-50 rounded-xl border border-slate-100 space-y-1">
                    <span className="font-semibold text-slate-800 block">Target Cadre</span>
                    <span className="text-slate-500">
                      Operational Forecasters, Regional Met Centres (RMC), Cyclone Warning Division
                    </span>
                  </div>

                  <div className="p-3 bg-slate-50 rounded-xl border border-slate-100 space-y-1">
                    <span className="font-semibold text-slate-800 block">Certification</span>
                    <span className="text-slate-500">
                      Auto-issues IMD Competency Certificate upon 100% completion & passing final quiz.
                    </span>
                  </div>

                  <div className="p-3 bg-emerald-50/70 border border-emerald-200 rounded-xl flex items-center gap-2.5 text-emerald-800">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span className="text-xs font-medium">
                      All syllabus requirements & MoES guidelines verified.
                    </span>
                  </div>
                </div>

                <div className="pt-2 space-y-2.5">
                  <button
                    type="button"
                    onClick={() => handlePublishCourse('Active')}
                    disabled={publishingStatus !== null || saveStatus === 'saving'}
                    className={`w-full py-3 bg-blue-600 text-white rounded-xl text-sm font-bold shadow-md transition-all flex items-center justify-center gap-2 ${
                      publishingStatus !== null || saveStatus === 'saving'
                        ? 'opacity-75 cursor-not-allowed'
                        : 'hover:bg-blue-700 active:bg-blue-800 cursor-pointer'
                    }`}
                  >
                    {publishingStatus === 'Active' ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Publishing Course...</span>
                      </>
                    ) : (
                      <>
                        <Send className="w-4 h-4" />
                        <span>Publish Course to Portal</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => handlePublishCourse('Draft')}
                    disabled={publishingStatus !== null || saveStatus === 'saving'}
                    className={`w-full py-2.5 bg-white border border-slate-200/90 text-slate-700 rounded-xl text-xs font-semibold shadow-xs transition-all flex items-center justify-center gap-2 ${
                      publishingStatus !== null || saveStatus === 'saving'
                        ? 'opacity-75 cursor-not-allowed'
                        : 'hover:bg-slate-50 cursor-pointer'
                    }`}
                  >
                    {publishingStatus === 'Draft' ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 text-slate-600 animate-spin" />
                        <span>Saving as Draft...</span>
                      </>
                    ) : (
                      <span>Save as Draft Only</span>
                    )}
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Bottom Action Bar */}
          <div className="flex items-center justify-between pt-4 border-t border-slate-200/80">
            <button
              type="button"
              onClick={() => setCurrentStep(2)}
              className="px-4 py-2 bg-white border border-slate-200/90 hover:bg-slate-50 text-slate-700 rounded-xl text-xs font-semibold transition-all shadow-xs cursor-pointer flex items-center gap-1.5"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Course Structure</span>
            </button>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* TRAINEE COURSE LEARNING PREVIEW MODAL */}
      {/* ======================================================== */}
      {isPreviewOpen && (() => {
        const previewModule = modules[previewModuleIdx] || modules[0];
        const previewLesson = previewModule?.lessons[previewLessonIdx] || previewModule?.lessons[0];
        const totalLessonsCount = modules.reduce((acc, m) => acc + m.lessons.length, 0);

        return (
          <div className="fixed inset-0 z-50 bg-slate-900/80 backdrop-blur-sm flex flex-col overflow-hidden animate-in fade-in duration-200">
            {/* Top Bar Banner indicating Trainer Preview Mode */}
            <div className="bg-slate-900 text-white px-4 py-2.5 flex items-center justify-between border-b border-slate-800 shrink-0">
              <div className="flex items-center gap-3">
                <span className="px-2.5 py-0.5 rounded-full bg-blue-600 text-[11px] font-bold tracking-wide uppercase text-white shadow-xs">
                  Trainee Learning View
                </span>
                <span className="text-xs text-slate-300 font-medium hidden sm:inline">
                  Interactive preview of how enrolled trainees will experience this course
                </span>
              </div>
              <div className="flex items-center gap-3">
                <span className="text-xs text-slate-400 font-medium hidden md:inline">
                  {previewModule?.code} · {previewLesson?.title}
                </span>
                <button
                  type="button"
                  onClick={() => setIsPreviewOpen(false)}
                  className="px-3 py-1 bg-white/10 hover:bg-white/20 text-white text-xs font-semibold rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>Exit Preview</span>
                </button>
              </div>
            </div>

            {/* Trainee Course Player Container */}
            <div className="flex-1 overflow-y-auto bg-[#f8fafc] p-3 sm:p-5 lg:p-6">
              <div className="max-w-[1500px] mx-auto space-y-4">
                {/* Course Header Bar */}
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-3 border-b border-slate-200/80 bg-white p-4 rounded-2xl border shadow-2xs">
                  <div>
                    <div className="flex items-center gap-1.5 text-xs text-slate-500 mb-1">
                      <span className="font-semibold text-blue-600 flex items-center gap-1">
                        <ArrowLeft className="w-3.5 h-3.5" />
                        <span>My Courses</span>
                      </span>
                      <span>›</span>
                      <span className="truncate max-w-xs sm:max-w-md font-medium text-slate-700">
                        {courseTitle || 'Cyclone Track Analysis & Dvorak Technique'}
                      </span>
                    </div>
                    <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
                      {courseTitle || 'Cyclone Track Analysis & Dvorak Technique'}
                    </h1>
                    <p className="text-xs text-slate-500 mt-0.5 font-medium">
                      {previewModule?.code} · {previewModule?.title}
                    </p>
                  </div>

                  <div className="flex items-center gap-4 shrink-0 flex-wrap">
                    <div className="flex items-center gap-2 pl-3 border-l border-slate-200">
                      <span className="text-xs font-bold text-slate-800">
                        {Math.round(((previewLessonIdx + 1) / (previewModule?.lessons.length || 1)) * 100)}% Complete
                      </span>
                      <div className="w-24 sm:w-28 h-2 bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className="h-2 bg-blue-600 rounded-full transition-all duration-300"
                          style={{
                            width: `${Math.round(((previewLessonIdx + 1) / (previewModule?.lessons.length || 1)) * 100)}%`,
                          }}
                        />
                      </div>
                    </div>
                  </div>
                </div>

                {/* 3-Column Trainee Grid */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                  {/* Left Column: Course Modules & Lessons Navigation (3 cols) */}
                  <div className="lg:col-span-3 bg-white rounded-2xl border border-slate-200/90 shadow-2xs p-3.5 space-y-3">
                    <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                      <div>
                        <h2 className="text-sm font-bold text-slate-900">Course Content</h2>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          {modules.length} Modules · {totalLessonsCount} Lessons
                        </p>
                      </div>
                    </div>

                    <div className="space-y-2 max-h-[calc(100vh-280px)] overflow-y-auto pr-1">
                      {modules.map((mod, mIdx) => {
                        const isModActive = mIdx === previewModuleIdx;
                        return (
                          <div
                            key={mod.id}
                            className="rounded-xl border border-slate-200/80 overflow-hidden"
                          >
                            <button
                              type="button"
                              onClick={() => {
                                setPreviewModuleIdx(mIdx);
                                setPreviewLessonIdx(0);
                              }}
                              className={`w-full px-3 py-2.5 flex items-center justify-between text-left text-xs font-bold transition-colors cursor-pointer ${
                                isModActive
                                  ? 'bg-blue-600 text-white'
                                  : 'bg-white hover:bg-slate-50 text-slate-800'
                              }`}
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <span
                                  className={`px-1.5 py-0.5 rounded-md text-[10.5px] font-bold ${
                                    isModActive
                                      ? 'bg-white text-blue-600'
                                      : 'bg-blue-50 text-blue-600'
                                  }`}
                                >
                                  {mod.code}
                                </span>
                                <span className="truncate">{mod.title}</span>
                              </div>
                              <span
                                className={`text-[11px] font-semibold shrink-0 ml-1.5 ${
                                  isModActive ? 'text-white/90' : 'text-slate-400'
                                }`}
                              >
                                {mod.lessons.length}
                              </span>
                            </button>

                            {isModActive && (
                              <div className="bg-slate-50/80 p-1.5 space-y-1 border-t border-slate-100">
                                {mod.lessons.map((lesson, lIdx) => {
                                  const isLessonActive = lIdx === previewLessonIdx;
                                  return (
                                    <button
                                      key={lesson.id}
                                      type="button"
                                      onClick={() => setPreviewLessonIdx(lIdx)}
                                      className={`w-full px-2.5 py-2 rounded-lg flex items-center justify-between text-left text-xs transition-colors cursor-pointer ${
                                        isLessonActive
                                          ? 'bg-blue-100/90 text-blue-700 font-bold shadow-2xs'
                                          : 'text-slate-700 hover:bg-white hover:text-slate-900'
                                      }`}
                                    >
                                      <div className="flex items-center gap-2 min-w-0 pr-2">
                                        <span
                                          className={`w-4 h-4 rounded-full grid place-items-center text-[10px] shrink-0 font-bold ${
                                            isLessonActive
                                              ? 'bg-blue-600 text-white'
                                              : 'bg-blue-50 text-blue-600'
                                          }`}
                                        >
                                          {isLessonActive ? (
                                            <Play className="w-2 h-2 fill-white" />
                                          ) : (
                                            '•'
                                          )}
                                        </span>
                                        <span className="truncate">
                                          {lesson.num || `${mIdx + 1}.${lIdx + 1}`} {lesson.title}
                                        </span>
                                      </div>
                                      <span className="text-[10px] font-medium text-slate-400 shrink-0">
                                        {lesson.duration || '30 mins'}
                                      </span>
                                    </button>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Center Column: Main Lesson Player Stage (6 cols) */}
                  <div className="lg:col-span-6 bg-white rounded-2xl border border-slate-200/90 shadow-2xs p-4 sm:p-6 space-y-5">
                    {/* Lesson Header Badges */}
                    <div className="flex items-center gap-2 flex-wrap text-xs">
                      <span className="px-2.5 py-1 rounded-md bg-blue-50 text-blue-600 font-bold text-[11px] flex items-center gap-1.5">
                        {previewLesson?.type === 'video' ? (
                          <>
                            <Video className="w-3.5 h-3.5" />
                            <span>Video Lecture</span>
                          </>
                        ) : previewLesson?.type === 'quiz' ? (
                          <>
                            <HelpCircle className="w-3.5 h-3.5" />
                            <span>Quiz Assessment</span>
                          </>
                        ) : previewLesson?.type === 'presentation' ? (
                          <>
                            <Presentation className="w-3.5 h-3.5" />
                            <span>Presentation Deck</span>
                          </>
                        ) : (
                          <>
                            <BookOpen className="w-3.5 h-3.5" />
                            <span>Text Lesson</span>
                          </>
                        )}
                      </span>
                      <span className="text-slate-400 text-[11px] flex items-center gap-1">
                        <span>·</span>
                        <span>{previewLesson?.duration || '30 mins'}</span>
                      </span>
                      <span className="px-2.5 py-1 rounded-md bg-slate-100 text-slate-700 font-semibold text-[11px] flex items-center gap-1">
                        <Eye className="w-3.5 h-3.5 text-slate-500" />
                        <span>Interactive Trainee Experience</span>
                      </span>
                    </div>

                    {/* Lesson Title & Heading */}
                    <div>
                      <h2 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
                        {previewLesson?.title || 'Numerical models for track prediction'}
                      </h2>
                      {previewLesson?.contentHeading && (
                        <h3 className="text-sm font-semibold text-blue-600 mt-1">
                          {previewLesson.contentHeading}
                        </h3>
                      )}
                    </div>

                    {/* Content View Based on Type */}
                    {previewLesson?.type === 'video' ? (
                      <div className="space-y-3">
                        <div className="w-full aspect-video rounded-2xl bg-slate-950 flex flex-col items-center justify-center text-white p-6 shadow-md border border-slate-800">
                          <div className="w-16 h-16 rounded-full bg-blue-600/90 hover:bg-blue-600 text-white flex items-center justify-center shadow-lg transition-transform hover:scale-105 cursor-pointer mb-3">
                            <Play className="w-7 h-7 fill-white translate-x-0.5" />
                          </div>
                          <p className="text-sm font-semibold text-slate-200">
                            Video Lecture Player
                          </p>
                          <p className="text-xs text-slate-400 mt-1">
                            {previewLesson?.title} · {previewLesson?.duration || '15 mins'}
                          </p>
                        </div>
                      </div>
                    ) : previewLesson?.type === 'presentation' ? (
                      <div className="w-full aspect-video rounded-2xl bg-slate-900 flex flex-col items-center justify-center text-white p-6 border border-slate-800">
                        <Presentation className="w-12 h-12 text-blue-400 mb-2" />
                        <p className="text-sm font-bold text-slate-200">Interactive Slide Viewer</p>
                        <p className="text-xs text-slate-400 mt-1">
                          Slide Deck: {previewLesson?.title}.pptx
                        </p>
                      </div>
                    ) : previewLesson?.type === 'quiz' ? (
                      <div className="p-5 rounded-2xl bg-amber-50/60 border border-amber-200 space-y-3">
                        <div className="flex items-center gap-2 text-amber-800 font-bold text-sm">
                          <HelpCircle className="w-5 h-5 text-amber-600" />
                          <span>Interactive Trainee Quiz Module</span>
                        </div>
                        <p className="text-xs text-amber-900 leading-relaxed">
                          Trainees will be presented with the configured multiple choice and scenario questions. Answers will be graded automatically upon completion.
                        </p>
                      </div>
                    ) : (
                      /* Rich Text Reading Layout */
                      <div className="prose prose-sm max-w-none text-slate-700 leading-relaxed space-y-3 pt-2 border-t border-slate-100">
                        <p className="whitespace-pre-line text-sm sm:text-base leading-relaxed text-slate-700">
                          {previewLesson?.contentBody ||
                            'Numerical Weather Prediction (NWP) models are used to estimate the future track of a tropical cyclone by solving the governing equations of atmospheric motion. These models assimilate observational data and generate forecast guidance at different lead times.'}
                        </p>
                      </div>
                    )}

                    {/* Key Takeaways Card */}
                    {previewLesson?.keyTakeaways && previewLesson.keyTakeaways.length > 0 && (
                      <div className="p-4 sm:p-5 rounded-2xl bg-blue-50/70 border border-blue-200/80 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                        <div className="flex-1 space-y-2">
                          <div className="flex items-center gap-1.5 text-xs font-bold text-blue-700">
                            <Sparkles className="w-4 h-4 text-blue-600" />
                            <span>Key takeaways</span>
                          </div>
                          <ul className="space-y-1 text-xs text-slate-700 list-disc pl-5">
                            {previewLesson.keyTakeaways.map((point, idx) => (
                              <li key={idx} className="leading-relaxed">
                                {point}
                              </li>
                            ))}
                          </ul>
                        </div>
                        <div className="w-28 h-20 rounded-xl bg-gradient-to-br from-blue-100 to-blue-200/80 grid place-items-center shrink-0 border border-blue-200 shadow-2xs">
                          <Sparkles className="w-8 h-8 text-blue-600" />
                        </div>
                      </div>
                    )}

                    {/* Trainee Lesson Navigation Footer */}
                    <div className="flex items-center justify-between gap-3 pt-4 border-t border-slate-100">
                      <button
                        type="button"
                        disabled={previewModuleIdx === 0 && previewLessonIdx === 0}
                        onClick={() => {
                          if (previewLessonIdx > 0) {
                            setPreviewLessonIdx(previewLessonIdx - 1);
                          } else if (previewModuleIdx > 0) {
                            const prevMod = modules[previewModuleIdx - 1];
                            setPreviewModuleIdx(previewModuleIdx - 1);
                            setPreviewLessonIdx(prevMod.lessons.length - 1);
                          }
                        }}
                        className={`px-4 py-2 rounded-xl text-xs font-semibold border transition-colors flex items-center gap-1 ${
                          previewModuleIdx === 0 && previewLessonIdx === 0
                            ? 'border-slate-200 text-slate-300 cursor-not-allowed bg-slate-50'
                            : 'border-slate-200 text-slate-700 hover:bg-slate-50 cursor-pointer'
                        }`}
                      >
                        <ChevronLeft className="w-3.5 h-3.5" />
                        <span>Previous lesson</span>
                      </button>

                      <span className="text-xs text-slate-500 font-medium hidden sm:inline">
                        Lesson {previewLessonIdx + 1} of {previewModule?.lessons.length || 1}
                      </span>

                      <button
                        type="button"
                        onClick={() => {
                          if (previewLessonIdx < (previewModule?.lessons.length || 1) - 1) {
                            setPreviewLessonIdx(previewLessonIdx + 1);
                          } else if (previewModuleIdx < modules.length - 1) {
                            setPreviewModuleIdx(previewModuleIdx + 1);
                            setPreviewLessonIdx(0);
                          } else {
                            showToast('Preview: Reached end of the course curriculum.');
                          }
                        }}
                        className="px-5 py-2 rounded-xl text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white transition-all cursor-pointer flex items-center gap-1 shadow-xs"
                      >
                        <span>
                          {previewModuleIdx === modules.length - 1 &&
                          previewLessonIdx === (previewModule?.lessons.length || 1) - 1
                            ? 'Completed ✓'
                            : 'Next lesson'}
                        </span>
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Right Column: Collapsible Trainee Resource Panel (3 cols) */}
                  <div className="lg:col-span-3 bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-hidden flex flex-col">
                    {/* Tabs */}
                    <div className="flex items-center border-b border-slate-200 bg-white">
                      <button
                        type="button"
                        onClick={() => setPreviewTab('materials')}
                        className={`flex-1 py-3 text-xs font-bold border-b-2 transition-colors cursor-pointer text-center ${
                          previewTab === 'materials'
                            ? 'border-blue-600 text-blue-600'
                            : 'border-transparent text-slate-500 hover:text-slate-800'
                        }`}
                      >
                        Materials
                      </button>
                      <button
                        type="button"
                        onClick={() => setPreviewTab('notes')}
                        className={`flex-1 py-3 text-xs font-bold border-b-2 transition-colors cursor-pointer text-center ${
                          previewTab === 'notes'
                            ? 'border-blue-600 text-blue-600'
                            : 'border-transparent text-slate-500 hover:text-slate-800'
                        }`}
                      >
                        Notes
                      </button>
                      <button
                        type="button"
                        onClick={() => setPreviewTab('discussion')}
                        className={`flex-1 py-3 text-xs font-bold border-b-2 transition-colors cursor-pointer text-center ${
                          previewTab === 'discussion'
                            ? 'border-blue-600 text-blue-600'
                            : 'border-transparent text-slate-500 hover:text-slate-800'
                        }`}
                      >
                        Discussion
                      </button>
                    </div>

                    <div className="p-4 space-y-4 text-xs">
                      {previewTab === 'materials' && (
                        <div className="space-y-3">
                          <h3 className="font-bold text-slate-900 text-xs">Lesson Materials</h3>
                          <p className="text-[11px] text-slate-500">
                            Downloadable files and reference documents provided by the trainer.
                          </p>
                          {previewLesson?.resources && previewLesson.resources.length > 0 ? (
                            <div className="space-y-2">
                              {previewLesson.resources.map((res, rIdx) => (
                                <div
                                  key={res.id || rIdx}
                                  className="p-2.5 rounded-xl border border-slate-100 hover:border-slate-200 bg-slate-50 flex items-center justify-between gap-2.5 transition-colors"
                                >
                                  <div className="flex items-center gap-2.5 min-w-0">
                                    <span
                                      className={`px-1.5 py-0.5 rounded text-[10px] font-bold shrink-0 ${
                                        res.type === 'pdf'
                                          ? 'bg-rose-100 text-rose-700'
                                          : res.type === 'ppt'
                                          ? 'bg-amber-100 text-amber-700'
                                          : 'bg-emerald-100 text-emerald-700'
                                      }`}
                                    >
                                      {res.type.toUpperCase()}
                                    </span>
                                    <div className="min-w-0">
                                      <p className="font-semibold text-slate-800 truncate">
                                        {res.name}
                                      </p>
                                      <p className="text-[10px] text-slate-400">{res.size}</p>
                                    </div>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => showToast(`Preview: Simulated download of ${res.name}`)}
                                    className="p-1 rounded-md text-slate-400 hover:text-blue-600 hover:bg-white cursor-pointer"
                                    title="Download file"
                                  >
                                    <Download className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              ))}
                            </div>
                          ) : (
                            <div className="py-6 text-center text-slate-400 text-xs italic">
                              No attached resources for this lesson.
                            </div>
                          )}
                        </div>
                      )}

                      {previewTab === 'notes' && (
                        <div className="space-y-3">
                          <h3 className="font-bold text-slate-900 text-xs">Personal Trainee Notes</h3>
                          <textarea
                            value={previewNotes}
                            onChange={(e) => setPreviewNotes(e.target.value)}
                            placeholder="Type notes during lesson study..."
                            className="w-full h-36 p-2.5 rounded-xl border border-slate-200 text-xs text-slate-800 focus:outline-hidden focus:ring-2 focus:ring-blue-500/20 resize-none font-sans"
                          />
                          <button
                            type="button"
                            onClick={() => showToast('Notes saved to your study journal.')}
                            className="w-full py-2 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded-xl text-xs transition-colors cursor-pointer"
                          >
                            Save Note
                          </button>
                        </div>
                      )}

                      {previewTab === 'discussion' && (
                        <div className="space-y-3">
                          <h3 className="font-bold text-slate-900 text-xs">Course Discussion</h3>
                          <div className="p-3 bg-slate-50 rounded-xl text-xs text-slate-600 border border-slate-100">
                            <p className="font-semibold text-slate-900">Dr. Ravi Menon (Trainer)</p>
                            <p className="mt-1 text-[11px] leading-relaxed">
                              Compare multiple ensemble model runs rather than relying exclusively on a single deterministic forecast track.
                            </p>
                          </div>
                          <p className="text-[11px] text-slate-400 italic">
                            Trainees can ask questions and discuss modules here.
                          </p>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
};
