import React, { useState, useMemo, useCallback, useRef, useEffect } from "react";
import { useTaskContext } from "@/contexts/task";
import { useProjectContext } from "@/contexts/ProjectContext";
import { Task } from "@/types/task";
import {
  format,
  startOfMonth,
  endOfMonth,
  startOfWeek,
  endOfWeek,
  addDays,
  addMonths,
  subMonths,
  addWeeks,
  subWeeks,
  isSameMonth,
  isSameDay,
  isToday,
  parseISO,
  isValid,
  startOfDay,
} from "date-fns";
import { zhCN } from "date-fns/locale";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon-park";
import { ChevronLeft, ChevronRight, LayoutGrid, Rows, ChevronDown } from "lucide-react";
import { useNavigate } from "react-router-dom";
import ProjectIcon from "@/components/ui/project-icon";
import { formatDateText } from "@/utils/taskUtils";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

type ViewMode = "month" | "week";

interface DayCell {
  date: Date;
  isCurrentMonth: boolean;
  isToday: boolean;
  tasks: Task[];
}

const Calendar: React.FC = () => {
  const { tasks, selectTask, selectProject, selectedTask } = useTaskContext();
  const { projects } = useProjectContext();
  const navigate = useNavigate();
  
  const [currentDate, setCurrentDate] = useState(new Date());
  const [viewMode, setViewMode] = useState<ViewMode>("month");
  const [selectedDate, setSelectedDate] = useState<Date | null>(null);
  const [highlightedTaskId, setHighlightedTaskId] = useState<string | null>(null);
  const [showTaskList, setShowTaskList] = useState(false);
  const [showMonthPicker, setShowMonthPicker] = useState(false);
  
  const calendarRef = useRef<HTMLDivElement>(null);
  const lastClickRef = useRef<{ type: 'date' | 'task'; id: string; time: number } | null>(null);

  const tasksByDate = useMemo(() => {
    const map: Record<string, Task[]> = {};
    
    for (const task of tasks) {
      if (task.deleted || task.abandoned) continue;
      
      if (task.date) {
        try {
          const parsed = parseISO(task.date);
          if (isValid(parsed)) {
            const dateKey = format(startOfDay(parsed), "yyyy-MM-dd");
            if (!map[dateKey]) {
              map[dateKey] = [];
            }
            map[dateKey].push(task);
          }
        } catch (e) {
          console.error("Invalid date format for task:", task.id);
        }
      }
    }
    
    return map;
  }, [tasks]);

  const getTasksForDate = useCallback((date: Date): Task[] => {
    const dateKey = format(date, "yyyy-MM-dd");
    return tasksByDate[dateKey] || [];
  }, [tasksByDate]);

  const monthDays = useMemo((): DayCell[] => {
    const monthStart = startOfMonth(currentDate);
    const monthEnd = endOfMonth(monthStart);
    const startDate = startOfWeek(monthStart, { weekStartsOn: 1 });
    const endDate = endOfWeek(monthEnd, { weekStartsOn: 1 });
    
    const days: DayCell[] = [];
    let day = startDate;
    
    while (day <= endDate) {
      days.push({
        date: day,
        isCurrentMonth: isSameMonth(day, monthStart),
        isToday: isToday(day),
        tasks: getTasksForDate(day),
      });
      day = addDays(day, 1);
    }
    
    return days;
  }, [currentDate, getTasksForDate]);

  const weekDays = useMemo((): DayCell[] => {
    const weekStart = startOfWeek(currentDate, { weekStartsOn: 1 });
    const days: DayCell[] = [];
    
    for (let i = 0; i < 7; i++) {
      const day = addDays(weekStart, i);
      days.push({
        date: day,
        isCurrentMonth: true,
        isToday: isToday(day),
        tasks: getTasksForDate(day),
      });
    }
    
    return days;
  }, [currentDate, getTasksForDate]);

  const weekDayNames = useMemo(() => {
    const weekStart = startOfWeek(new Date(), { weekStartsOn: 1 });
    return Array.from({ length: 7 }, (_, i) => {
      return format(addDays(weekStart, i), "EEE", { locale: zhCN });
    });
  }, []);

  const selectedDateTasks = useMemo(() => {
    if (!selectedDate) return [];
    return getTasksForDate(selectedDate);
  }, [selectedDate, getTasksForDate]);

  const navigateToTasks = useCallback((date: Date, taskId?: string) => {
    const dateStr = format(date, "yyyy-MM-dd");
    
    const customDateFilter = `date:${dateStr}`;
    selectProject(customDateFilter);
    
    if (taskId) {
      selectTask(taskId);
      setHighlightedTaskId(taskId);
    }
    
    navigate("/", {
      state: {
        filterDate: dateStr,
        highlightedTaskId: taskId,
      }
    });
  }, [navigate, selectProject, selectTask]);

  const isTaskExpired = useCallback((task: Task): boolean => {
    if (task.completed) return false;
    if (!task.date) return false;
    
    try {
      const parsed = parseISO(task.date);
      if (!isValid(parsed)) return false;
      const today = startOfDay(new Date());
      return parsed < today;
    } catch {
      return false;
    }
  }, []);

  const handleDateClick = useCallback((date: Date) => {
    const now = Date.now();
    const dateId = format(date, "yyyy-MM-dd");
    
    if (lastClickRef.current && 
        lastClickRef.current.type === 'date' && 
        lastClickRef.current.id === dateId &&
        now - lastClickRef.current.time < 250) {
      lastClickRef.current = null;
      navigateToTasks(date);
      return;
    }
    
    lastClickRef.current = { type: 'date', id: dateId, time: now };
    
    if (selectedDate && isSameDay(selectedDate, date)) {
      setShowTaskList(false);
      setSelectedDate(null);
    } else {
      setSelectedDate(date);
      setShowTaskList(true);
    }
    
    setTimeout(() => {
      if (lastClickRef.current?.id === dateId && lastClickRef.current.type === 'date') {
        lastClickRef.current = null;
      }
    }, 250);
  }, [selectedDate, navigateToTasks]);

  const handleTaskClick = useCallback((task: Task) => {
    const now = Date.now();
    const taskId = task.id;
    
    if (lastClickRef.current && 
        lastClickRef.current.type === 'task' && 
        lastClickRef.current.id === taskId &&
        now - lastClickRef.current.time < 250) {
      lastClickRef.current = null;
      if (task.date) {
        const parsed = parseISO(task.date);
        if (isValid(parsed)) {
          navigateToTasks(parsed, task.id);
        }
      }
      return;
    }
    
    lastClickRef.current = { type: 'task', id: taskId, time: now };
    selectTask(task.id);
    
    setTimeout(() => {
      if (lastClickRef.current?.id === taskId && lastClickRef.current.type === 'task') {
        lastClickRef.current = null;
      }
    }, 250);
  }, [selectTask, navigateToTasks]);

  const handleCalendarClickOutside = useCallback((event: React.MouseEvent) => {
    const target = event.target as HTMLElement;
    
    const isTaskListItem = target.closest('[data-task-list-item]');
    const isDayCell = target.closest('[data-day-cell]');
    const isButton = target.closest('button');
    
    if (!isTaskListItem && !isDayCell && !isButton) {
      setShowTaskList(false);
      setSelectedDate(null);
    }
  }, []);

  const handlePrev = useCallback(() => {
    if (viewMode === "month") {
      setCurrentDate(subMonths(currentDate, 1));
    } else {
      setCurrentDate(subWeeks(currentDate, 1));
    }
  }, [currentDate, viewMode]);

  const handleNext = useCallback(() => {
    if (viewMode === "month") {
      setCurrentDate(addMonths(currentDate, 1));
    } else {
      setCurrentDate(addWeeks(currentDate, 1));
    }
  }, [currentDate, viewMode]);

  const handleToday = useCallback(() => {
    setCurrentDate(new Date());
  }, []);

  const handleMonthSelect = useCallback((year: number, month: number) => {
    setCurrentDate(new Date(year, month, 1));
    setShowMonthPicker(false);
  }, []);

  const getProjectName = useCallback((projectId: string | undefined): string => {
    if (!projectId) return "无清单";
    const project = projects.find(p => p.id === projectId);
    return project?.name || projectId;
  }, [projects]);

  const getProjectIcon = useCallback((projectId: string | undefined): string => {
    if (!projectId) return "folder";
    const project = projects.find(p => p.id === projectId);
    return project?.icon || "folder";
  }, [projects]);

  const getTaskStatusColor = useCallback((task: Task): string => {
    if (task.completed) return "text-gray-400 line-through";
    if (task.date) {
      const parsed = parseISO(task.date);
      if (isValid(parsed)) {
        const today = startOfDay(new Date());
        if (parsed < today) {
          return "text-red-500";
        }
      }
    }
    return "";
  }, []);

  const getTaskStatusLabel = useCallback((task: Task): { label: string; className: string } | null => {
    if (task.completed) {
      return { label: "已完成", className: "bg-gray-100 text-gray-500 dark:bg-gray-700" };
    }
    if (isTaskExpired(task)) {
      return { label: "已过期", className: "bg-red-100 text-red-600 dark:bg-red-900/30 dark:text-red-400" };
    }
    return null;
  }, [isTaskExpired]);

  const renderMonthPicker = () => {
    const currentYear = currentDate.getFullYear();
    const years = Array.from({ length: 10 }, (_, i) => currentYear - 5 + i);
    const months = [
      { value: 0, label: "一月" },
      { value: 1, label: "二月" },
      { value: 2, label: "三月" },
      { value: 3, label: "四月" },
      { value: 4, label: "五月" },
      { value: 5, label: "六月" },
      { value: 6, label: "七月" },
      { value: 7, label: "八月" },
      { value: 8, label: "九月" },
      { value: 9, label: "十月" },
      { value: 10, label: "十一月" },
      { value: 11, label: "十二月" },
    ];

    return (
      <DropdownMenu open={showMonthPicker} onOpenChange={setShowMonthPicker}>
        <DropdownMenuTrigger asChild>
          <Button
            variant="default"
            size="sm"
            className="h-9 text-sm font-medium flex items-center gap-1 bg-gray-100 hover:bg-gray-200 dark:bg-gray-700 dark:hover:bg-gray-600 border border-gray-300 dark:border-gray-600"
          >
            {viewMode === "month"
              ? format(currentDate, "yyyy年M月", { locale: zhCN })
              : `${format(startOfWeek(currentDate, { weekStartsOn: 1 }), "M月d日", { locale: zhCN })} - ${format(addDays(startOfWeek(currentDate, { weekStartsOn: 1 }), 6), "M月d日", { locale: zhCN })}`
            }
            <ChevronDown className="h-4 w-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="center" className="w-64 p-0">
          <div className="p-3 border-b border-gray-100 dark:border-gray-800">
            <div className="text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
              选择年份
            </div>
            <div className="grid grid-cols-5 gap-1">
              {years.map(year => (
                <DropdownMenuItem
                  key={year}
                  className={cn(
                    "text-center justify-center h-8 text-sm",
                    year === currentYear && "bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300 font-medium"
                  )}
                  onClick={() => {
                    setCurrentDate(new Date(year, currentDate.getMonth(), 1));
                  }}
                >
                  {year}
                </DropdownMenuItem>
              ))}
            </div>
          </div>
          <div className="p-3">
            <div className="text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
              选择月份
            </div>
            <div className="grid grid-cols-4 gap-1">
              {months.map(month => (
                <DropdownMenuItem
                  key={month.value}
                  className={cn(
                    "text-center justify-center h-8 text-sm",
                    month.value === currentDate.getMonth() && "bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300 font-medium"
                  )}
                  onClick={() => handleMonthSelect(currentDate.getFullYear(), month.value)}
                >
                  {month.label}
                </DropdownMenuItem>
              ))}
            </div>
          </div>
        </DropdownMenuContent>
      </DropdownMenu>
    );
  };

  const renderDayCell = useCallback((day: DayCell, isWeekView: boolean = false) => {
    const isSelected = selectedDate && isSameDay(selectedDate, day.date);
    const hasTasks = day.tasks.length > 0;
    
    return (
      <div
        key={format(day.date, "yyyy-MM-dd")}
        data-day-cell
        className={cn(
          "relative border border-gray-200 dark:border-gray-700 transition-all duration-200 cursor-pointer",
          isWeekView ? "h-full min-h-32" : "h-20",
          !day.isCurrentMonth && "bg-gray-50 dark:bg-gray-800/50",
          day.isCurrentMonth && !day.isToday && !isSelected && "hover:bg-gray-50 dark:hover:bg-gray-800",
          day.isToday && "bg-blue-50 dark:bg-blue-900/20",
          isSelected && "ring-2 ring-brand-orange ring-inset bg-orange-50 dark:bg-orange-900/20"
        )}
        onClick={() => handleDateClick(day.date)}
      >
        <div className="p-1">
          <div
            className={cn(
              "text-xs font-medium w-6 h-6 flex items-center justify-center rounded-full",
              day.isToday && "bg-brand-orange text-white",
              isSelected && !day.isToday && "bg-orange-100 dark:bg-orange-800/50 text-orange-700 dark:text-orange-300",
              !day.isToday && !isSelected && day.isCurrentMonth && "text-gray-700 dark:text-gray-300",
              !day.isCurrentMonth && "text-gray-400 dark:text-gray-500"
            )}
          >
            {format(day.date, "d")}
          </div>
          
          {hasTasks && (
            <div className="mt-0.5 space-y-0.5 max-h-12 overflow-hidden">
              {day.tasks.slice(0, 2).map((task) => (
                <div
                  key={task.id}
                  className={cn(
                    "text-xs truncate px-1 py-0.5 rounded",
                    task.completed
                      ? "bg-gray-100 dark:bg-gray-700 text-gray-400 line-through"
                      : isTaskExpired(task)
                      ? "bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-400"
                      : task.flagged
                      ? "bg-orange-100 dark:bg-orange-900/30 text-orange-700 dark:text-orange-300"
                      : "bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300"
                  )}
                >
                  {task.flagged && <span className="mr-0.5">⚑</span>}
                  {task.title}
                </div>
              ))}
              {day.tasks.length > 2 && (
                <div className="text-xs text-gray-400 px-1">
                  +{day.tasks.length - 2}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    );
  }, [selectedDate, handleDateClick, isTaskExpired]);

  const renderTaskList = () => {
    if (!showTaskList || !selectedDate) {
      return null;
    }
    
    return (
      <div className="border border-gray-200 dark:border-gray-700 rounded-lg bg-white dark:bg-gray-900 flex-shrink-0">
        <div className="p-4">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-medium text-gray-700 dark:text-gray-300">
              <Icon icon="calendar" size="16" className="inline mr-1.5" />
              {format(selectedDate, "yyyy年M月d日 EEEE", { locale: zhCN })}
              <span className="ml-2 text-gray-400 font-normal">
                ({selectedDateTasks.length} 个任务)
              </span>
            </h3>
            <Button
              variant="ghost"
              size="sm"
              className="h-7 text-xs"
              onClick={() => navigateToTasks(selectedDate)}
            >
              查看全部
            </Button>
          </div>
          
          {selectedDateTasks.length === 0 ? (
            <div className="text-center text-gray-400 py-8">
              <Icon icon="calendar" size="32" className="mx-auto mb-2 opacity-50" />
              <p className="text-sm">没有任务</p>
            </div>
          ) : (
            <div className="space-y-2 max-h-52 overflow-y-auto">
              {selectedDateTasks.map((task) => {
                const statusLabel = getTaskStatusLabel(task);
                
                return (
                  <div
                    key={task.id}
                    data-task-list-item
                    className={cn(
                      "flex items-center gap-3 p-3 rounded-lg cursor-pointer transition-colors",
                      "hover:bg-gray-50 dark:hover:bg-gray-800",
                      highlightedTaskId === task.id && "bg-orange-50 dark:bg-orange-900/20",
                      selectedTask?.id === task.id && "bg-gray-100 dark:bg-gray-800"
                    )}
                    onClick={() => handleTaskClick(task)}
                  >
                    <div
                      className={cn(
                        "h-4 w-4 flex-shrink-0 border rounded-full flex items-center justify-center",
                        task.completed
                          ? "border-gray-300 bg-gray-100 dark:bg-gray-700"
                          : "border-gray-300 dark:border-gray-600"
                      )}
                    >
                      {task.completed && (
                        <svg
                          xmlns="http://www.w3.org/2000/svg"
                          viewBox="0 0 24 24"
                          fill="#666"
                          width="10"
                          height="10"
                        >
                          <path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z" />
                        </svg>
                      )}
                    </div>
                    
                    {task.icon && (
                      <span className="text-sm flex-shrink-0">{task.icon}</span>
                    )}
                    
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-1">
                        <div
                          className={cn(
                            "text-sm truncate",
                            getTaskStatusColor(task)
                          )}
                        >
                          {task.flagged && (
                            <Icon icon="flag" size="12" className="inline mr-1 text-rose-600" />
                          )}
                          {task.title}
                        </div>
                        
                        {statusLabel && (
                          <span className={cn(
                            "flex-shrink-0 text-xs px-1.5 py-0.5 rounded",
                            statusLabel.className
                          )}>
                            {statusLabel.label}
                          </span>
                        )}
                      </div>
                      
                      <div className="flex items-center gap-3 text-xs text-gray-500 dark:text-gray-400">
                        <span className="flex items-center gap-1">
                          <ProjectIcon
                            icon={getProjectIcon(task.project)}
                            size={12}
                            className="h-3 w-3"
                          />
                          {getProjectName(task.project)}
                        </span>
                        
                        {task.date && (() => {
                          const parsed = parseISO(task.date);
                          if (!isValid(parsed)) return null;
                          return (
                            <span className="flex items-center gap-1">
                              <Icon icon="calendar" size="12" className="h-3 w-3" />
                              截止: {formatDateText(parsed)}
                            </span>
                          );
                        })()}
                      </div>
                    </div>
                    
                    <Icon
                      icon="right"
                      size="14"
                      className="text-gray-300 flex-shrink-0"
                    />
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <div
      className="flex flex-col h-full bg-white dark:bg-gray-900 p-3"
      onClick={handleCalendarClickOutside}
    >
      <div className="flex items-center justify-between px-4 py-3 border border-gray-200 dark:border-gray-700 rounded-lg mb-3 bg-gray-50/80 dark:bg-gray-800/50">
        <div className="flex items-center gap-2">
          <Icon icon="calendar" size="20" className="text-brand-orange" />
          <h1 className="text-lg font-medium text-gray-900 dark:text-gray-100">
            日历视图
          </h1>
        </div>
        
        <div className="flex items-center gap-2">
          <div className="flex items-center border-2 border-gray-300 dark:border-gray-600 rounded-lg overflow-hidden bg-white dark:bg-gray-800">
            <Button
              variant={viewMode === "month" ? "default" : "ghost"}
              size="sm"
              className={cn(
                "h-9 px-4 rounded-none font-medium",
                viewMode === "month" 
                  ? "bg-gray-200 hover:bg-gray-300 dark:bg-gray-600 dark:hover:bg-gray-500 text-gray-800 dark:text-gray-200" 
                  : "bg-transparent hover:bg-gray-100 dark:hover:bg-gray-700 text-gray-600 dark:text-gray-400"
              )}
              onClick={() => setViewMode("month")}
            >
              <LayoutGrid className="h-4 w-4 mr-1.5" />
              月视图
            </Button>
            <div className="w-px bg-gray-300 dark:bg-gray-600" />
            <Button
              variant={viewMode === "week" ? "default" : "ghost"}
              size="sm"
              className={cn(
                "h-9 px-4 rounded-none font-medium",
                viewMode === "week" 
                  ? "bg-gray-200 hover:bg-gray-300 dark:bg-gray-600 dark:hover:bg-gray-500 text-gray-800 dark:text-gray-200" 
                  : "bg-transparent hover:bg-gray-100 dark:hover:bg-gray-700 text-gray-600 dark:text-gray-400"
              )}
              onClick={() => setViewMode("week")}
            >
              <Rows className="h-4 w-4 mr-1.5" />
              周视图
            </Button>
          </div>
          
          <div className="flex items-center gap-1 ml-2">
            <Button
              variant="default"
              size="icon"
              className="h-9 w-9 bg-gray-100 hover:bg-gray-200 dark:bg-gray-700 dark:hover:bg-gray-600 border border-gray-300 dark:border-gray-600"
              onClick={handlePrev}
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            
            <Button
              variant="default"
              size="sm"
              className="h-9 text-sm font-medium bg-gray-100 hover:bg-gray-200 dark:bg-gray-700 dark:hover:bg-gray-600 border border-gray-300 dark:border-gray-600"
              onClick={handleToday}
            >
              今天
            </Button>
            
            <Button
              variant="default"
              size="icon"
              className="h-9 w-9 bg-gray-100 hover:bg-gray-200 dark:bg-gray-700 dark:hover:bg-gray-600 border border-gray-300 dark:border-gray-600"
              onClick={handleNext}
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
          
          <div className="ml-2">
            {renderMonthPicker()}
          </div>
        </div>
      </div>
      
      <div className="flex-1 flex flex-col gap-3 overflow-hidden">
        <div
          ref={calendarRef}
          className="flex-1 flex flex-col border border-gray-200 dark:border-gray-700 rounded-lg bg-white dark:bg-gray-900 p-3"
        >
          {viewMode === "month" ? (
            <div className="flex-1 flex flex-col">
              <div className="grid grid-cols-7 gap-0 mb-1">
                {weekDayNames.map((dayName) => (
                  <div
                    key={dayName}
                    className="text-center text-xs font-medium text-gray-500 dark:text-gray-400 py-1.5"
                  >
                    {dayName}
                  </div>
                ))}
              </div>
              
              <div className="flex-1 grid grid-cols-7 grid-rows-6 gap-0">
                {monthDays.map((day) => renderDayCell(day))}
              </div>
            </div>
          ) : (
            <div className="flex-1 flex flex-col">
              <div className="grid grid-cols-7 gap-0 mb-1">
                {weekDays.map((day) => (
                  <div
                    key={format(day.date, "yyyy-MM-dd")}
                    className={cn(
                      "text-center py-2 border-b-2",
                      selectedDate && isSameDay(selectedDate, day.date)
                        ? "border-brand-orange"
                        : "border-transparent"
                    )}
                  >
                    <div className="text-xs font-medium text-gray-500 dark:text-gray-400 mb-0.5">
                      {format(day.date, "EEE", { locale: zhCN })}
                    </div>
                    <div
                      className={cn(
                        "text-base font-medium w-7 h-7 mx-auto flex items-center justify-center rounded-full",
                        day.isToday && "bg-brand-orange text-white",
                        selectedDate && isSameDay(selectedDate, day.date) && !day.isToday && "bg-orange-100 dark:bg-orange-800/50 text-orange-700 dark:text-orange-300",
                        !day.isToday && !(selectedDate && isSameDay(selectedDate, day.date)) && "text-gray-700 dark:text-gray-300"
                      )}
                    >
                      {format(day.date, "d")}
                    </div>
                  </div>
                ))}
              </div>
              
              <div className="flex-1 grid grid-cols-7 gap-0">
                {weekDays.map((day) => renderDayCell(day, true))}
              </div>
            </div>
          )}
        </div>
        
        {renderTaskList()}
      </div>
      
      <div className="mt-3 border border-gray-200 dark:border-gray-700 rounded-lg px-4 py-2 bg-gray-50 dark:bg-gray-800/50 flex-shrink-0">
        <div className="flex items-center gap-4 text-xs text-gray-500 dark:text-gray-400">
          <div className="flex items-center gap-1.5">
            <div className="w-3 h-3 rounded-full bg-brand-orange" />
            <span>今天</span>
          </div>
          <div className="flex items-center gap-1.5">
            <div className="w-3 h-3 rounded bg-blue-100 dark:bg-blue-900/30" />
            <span>待办任务</span>
          </div>
          <div className="flex items-center gap-1.5">
            <div className="w-3 h-3 rounded bg-red-50 dark:bg-red-900/20" />
            <span>已过期</span>
          </div>
          <div className="flex items-center gap-1.5">
            <div className="w-3 h-3 rounded bg-orange-100 dark:bg-orange-900/30" />
            <span>已标记</span>
          </div>
          <div className="flex items-center gap-1.5">
            <div className="w-3 h-3 rounded bg-gray-100 dark:bg-gray-700" />
            <span>已完成</span>
          </div>
          <span className="ml-auto">
            提示：单击日期查看任务，双击跳转管理页面
          </span>
        </div>
      </div>
    </div>
  );
};

export default Calendar;
