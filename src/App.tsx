import {
  Box,
  Button,
  Card,
  CardBody,
  Checkbox,
  chakra,
  Collapse,
  Container,
  Divider,
  Flex,
  Heading,
  HStack,
  IconButton,
  Input,
  SlideFade,
  Stack,
  Text,
  Tag,
  shouldForwardProp,
  useColorModeValue,
} from "@chakra-ui/react";
import {
  CheckIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  DeleteIcon,
  DragHandleIcon,
  SmallCloseIcon,
} from "@chakra-ui/icons";
import { isValidMotionProp, motion } from "framer-motion";
import {
  FormEvent,
  PointerEvent as ReactPointerEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

type TodoItem = {
  id: number;
  text: string;
  completed: boolean;
  createdAt: string;
};

type TodoList = {
  id: number;
  title: string;
  createdAt: string;
  todos: TodoItem[];
};

const STORAGE_KEY = "nirmala-multi-list-v1";
const HOLD_TO_REORDER_MS = 450;
const getPointerCancelDistance = (pointerType: string) => {
  switch (pointerType) {
    case "touch":
      return 24;
    case "pen":
      return 18;
    default:
      return 10;
  }
};

type DragState = {
  listId: number;
  taskId: number;
  overTaskId: number;
  placement: "above" | "below";
};

const MotionBox = chakra(motion.div, {
  shouldForwardProp: (prop) =>
    isValidMotionProp(prop) || shouldForwardProp(prop),
});

const isValidTodoItem = (todo: unknown): todo is TodoItem => {
  if (!todo || typeof todo !== "object") {
    return false;
  }

  const typedTodo = todo as Partial<TodoItem>;
  return (
    typeof typedTodo.id === "number" &&
    typeof typedTodo.text === "string" &&
    typeof typedTodo.completed === "boolean" &&
    typeof typedTodo.createdAt === "string"
  );
};

const readStoredLists = (): TodoList[] => {
  if (typeof window === "undefined") {
    return [];
  }

  try {
    const rawValue = window.localStorage.getItem(STORAGE_KEY);
    if (!rawValue) {
      return [];
    }

    const parsedValue = JSON.parse(rawValue) as unknown;
    if (!Array.isArray(parsedValue)) {
      return [];
    }

    return parsedValue
      .filter((list): list is TodoList => {
        if (!list || typeof list !== "object") {
          return false;
        }

        const typedList = list as Partial<TodoList>;
        return (
          typeof typedList.id === "number" &&
          typeof typedList.title === "string" &&
          typeof typedList.createdAt === "string" &&
          Array.isArray(typedList.todos) &&
          typedList.todos.every(isValidTodoItem)
        );
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch {
    return [];
  }
};

const formatDateLabel = (isoDate: string) => {
  const date = new Date(isoDate);
  return date.toLocaleDateString(undefined, {
    weekday: "short",
    day: "numeric",
    month: "short",
  });
};

const App = () => {
  const [lists, setLists] = useState<TodoList[]>(() => readStoredLists());
  const [newListTitle, setNewListTitle] = useState("");
  const [draftTasks, setDraftTasks] = useState<Record<number, string>>({});
  const [expandedLists, setExpandedLists] = useState<Record<number, boolean>>(
    {},
  );
  const [editingTasks, setEditingTasks] = useState<Record<number, string>>({});
  const [activeDrag, setActiveDrag] = useState<DragState | null>(null);
  const [holdHintTaskId, setHoldHintTaskId] = useState<number | null>(null);
  const holdTimerRef = useRef<number | null>(null);
  const activeDragRef = useRef<DragState | null>(null);
  const pressedTaskRef = useRef<{
    listId: number;
    taskId: number;
    startX: number;
    startY: number;
    pointerType: string;
  } | null>(null);

  const totalTasks = useMemo(
    () => lists.reduce((sum, list) => sum + list.todos.length, 0),
    [lists],
  );

  const totalCompleted = useMemo(
    () =>
      lists.reduce(
        (sum, list) => sum + list.todos.filter((todo) => todo.completed).length,
        0,
      ),
    [lists],
  );

  useEffect(() => {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(lists));
  }, [lists]);

  useEffect(
    () => () => {
      if (holdTimerRef.current !== null) {
        window.clearTimeout(holdTimerRef.current);
      }
    },
    [],
  );

  const handleCreateList = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmedTitle = newListTitle.trim();

    if (!trimmedTitle) {
      return;
    }

    const newListId = Date.now();
    const createdAt = new Date().toISOString();

    setLists((previousLists) => [
      { id: newListId, title: trimmedTitle, createdAt, todos: [] },
      ...previousLists,
    ]);
    setExpandedLists((previousExpandedLists) => ({
      ...previousExpandedLists,
      [newListId]: true,
    }));
    setDraftTasks((previousDrafts) => ({ ...previousDrafts, [newListId]: "" }));
    setNewListTitle("");
  };

  const toggleList = (listId: number, isFirstList: boolean) => {
    if (isFirstList) {
      return;
    }

    setExpandedLists((previousExpandedLists) => ({
      ...previousExpandedLists,
      [listId]: !previousExpandedLists[listId],
    }));
  };

  const setDraftTask = (listId: number, value: string) => {
    setDraftTasks((previousDrafts) => ({ ...previousDrafts, [listId]: value }));
  };

  const addTaskToList = (listId: number) => {
    const rawText = draftTasks[listId] ?? "";
    const trimmedText = rawText.trim();

    if (!trimmedText) {
      return;
    }

    setLists((previousLists) =>
      previousLists.map((list) =>
        list.id === listId
          ? {
              ...list,
              todos: [
                ...list.todos,
                {
                  id: Date.now(),
                  text: trimmedText,
                  completed: false,
                  createdAt: new Date().toISOString(),
                },
              ],
            }
          : list,
      ),
    );
    setDraftTasks((previousDrafts) => ({ ...previousDrafts, [listId]: "" }));
  };

  const toggleTask = (listId: number, taskId: number) => {
    setLists((previousLists) =>
      previousLists.map((list) =>
        list.id === listId
          ? {
              ...list,
              todos: list.todos.map((todo) =>
                todo.id === taskId
                  ? { ...todo, completed: !todo.completed }
                  : todo,
              ),
            }
          : list,
      ),
    );
  };

  const deleteTask = (listId: number, taskId: number) => {
    setLists((previousLists) =>
      previousLists.map((list) =>
        list.id === listId
          ? {
              ...list,
              todos: list.todos.filter((todo) => todo.id !== taskId),
            }
          : list,
      ),
    );
    setEditingTasks((previousEditingTasks) => {
      const nextEditingTasks = { ...previousEditingTasks };
      delete nextEditingTasks[taskId];
      return nextEditingTasks;
    });
  };

  const startEditingTask = (taskId: number, currentText: string) => {
    setEditingTasks((previousEditingTasks) => ({
      ...previousEditingTasks,
      [taskId]: currentText,
    }));
  };

  const setEditingTaskValue = (taskId: number, value: string) => {
    setEditingTasks((previousEditingTasks) => ({
      ...previousEditingTasks,
      [taskId]: value,
    }));
  };

  const cancelEditingTask = (taskId: number) => {
    setEditingTasks((previousEditingTasks) => {
      const nextEditingTasks = { ...previousEditingTasks };
      delete nextEditingTasks[taskId];
      return nextEditingTasks;
    });
  };

  const saveTaskEdit = (listId: number, taskId: number) => {
    const rawText = editingTasks[taskId] ?? "";
    const trimmedText = rawText.trim();

    if (!trimmedText) {
      return;
    }

    setLists((previousLists) =>
      previousLists.map((list) =>
        list.id === listId
          ? {
              ...list,
              todos: list.todos.map((todo) =>
                todo.id === taskId ? { ...todo, text: trimmedText } : todo,
              ),
            }
          : list,
      ),
    );
    cancelEditingTask(taskId);
  };

  const moveTaskToPosition = useCallback((
    listId: number,
    taskId: number,
    targetTaskId: number,
    placement: "above" | "below",
  ) => {
    setLists((previousLists) =>
      previousLists.map((list) => {
        if (list.id !== listId) {
          return list;
        }

        const currentIndex = list.todos.findIndex((todo) => todo.id === taskId);
        const targetIndex = list.todos.findIndex(
          (todo) => todo.id === targetTaskId,
        );

        if (
          currentIndex === -1 ||
          targetIndex === -1 ||
          taskId === targetTaskId
        ) {
          return list;
        }

        const nextTodos = [...list.todos];
        const [movedTask] = nextTodos.splice(currentIndex, 1);
        const adjustedTargetIndex =
          currentIndex < targetIndex ? targetIndex - 1 : targetIndex;
        const insertAt =
          placement === "above" ? adjustedTargetIndex : adjustedTargetIndex + 1;

        if (insertAt === currentIndex) {
          return list;
        }

        nextTodos.splice(insertAt, 0, movedTask);

        return {
          ...list,
          todos: nextTodos,
        };
      }),
    );
  }, []);

  const deleteList = (listId: number) => {
    setLists((previousLists) =>
      previousLists.filter((list) => list.id !== listId),
    );
  };

  const cardBg = useColorModeValue("whiteAlpha.950", "rgba(17, 24, 39, 0.92)");
  const cardBorder = useColorModeValue(
    "rgba(148, 163, 184, 0.18)",
    "rgba(148, 163, 184, 0.18)",
  );
  const sectionBg = useColorModeValue(
    "rgba(248, 250, 252, 0.92)",
    "rgba(30, 41, 59, 0.82)",
  );
  const sectionBorder = useColorModeValue(
    "rgba(203, 213, 225, 0.95)",
    "rgba(148, 163, 184, 0.18)",
  );
  const focusedSectionBg = useColorModeValue(
    "rgba(240, 253, 250, 0.98)",
    "rgba(15, 55, 64, 0.86)",
  );
  const focusedSectionBorder = useColorModeValue(
    "rgba(45, 212, 191, 0.48)",
    "rgba(45, 212, 191, 0.34)",
  );
  const inputPanelBg = useColorModeValue(
    "rgba(255, 255, 255, 0.72)",
    "rgba(15, 23, 42, 0.38)",
  );
  const inputPanelBorder = useColorModeValue(
    "rgba(203, 213, 225, 0.92)",
    "rgba(148, 163, 184, 0.14)",
  );
  const taskBg = useColorModeValue(
    "rgba(255, 255, 255, 0.98)",
    "rgba(15, 23, 42, 0.84)",
  );
  const taskBorder = useColorModeValue(
    "rgba(203, 213, 225, 0.92)",
    "rgba(148, 163, 184, 0.16)",
  );
  const dragBorder = useColorModeValue("teal.400", "teal.300");
  const taskText = useColorModeValue("gray.700", "gray.100");
  const mutedText = useColorModeValue("gray.500", "gray.400");
  const taskShadow = useColorModeValue(
    "0 10px 24px rgba(15, 23, 42, 0.06)",
    "0 10px 24px rgba(2, 6, 23, 0.24)",
  );
  const listShadow = useColorModeValue(
    "0 14px 34px rgba(15, 23, 42, 0.07)",
    "0 14px 34px rgba(2, 6, 23, 0.22)",
  );
  const focusedListShadow = useColorModeValue(
    "0 18px 42px rgba(13, 148, 136, 0.12)",
    "0 18px 42px rgba(13, 148, 136, 0.16)",
  );
  const dragShadow = useColorModeValue(
    "0 18px 40px rgba(45, 212, 191, 0.16)",
    "0 18px 40px rgba(45, 212, 191, 0.2)",
  );
  const dragHandleColor = useColorModeValue("gray.400", "gray.500");
  const dragHandleActiveColor = useColorModeValue("teal.500", "teal.200");

  const clearPressState = () => {
    if (holdTimerRef.current !== null) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }

    pressedTaskRef.current = null;
    setHoldHintTaskId(null);
  };

  const setDragState = useCallback((nextDragState: DragState | null) => {
    activeDragRef.current = nextDragState;
    setActiveDrag(nextDragState);
  }, []);

  const updateDragTarget = useCallback(
    (clientX: number, clientY: number) => {
      const pressedTask = pressedTaskRef.current;
      if (!pressedTask || !activeDragRef.current) {
        return;
      }

      const element = document.elementFromPoint(clientX, clientY);
      const taskElement = element?.closest(
        "[data-task-id]",
      ) as HTMLElement | null;

      if (!taskElement) {
        return;
      }

      const overTaskId = Number(taskElement.dataset.taskId);
      const overListId = Number(taskElement.dataset.listId);

      if (
        Number.isNaN(overTaskId) ||
        Number.isNaN(overListId) ||
        overListId !== pressedTask.listId
      ) {
        return;
      }

      const bounds = taskElement.getBoundingClientRect();
      const placement =
        clientY < bounds.top + bounds.height / 2 ? "above" : "below";

      setDragState({
        listId: pressedTask.listId,
        taskId: pressedTask.taskId,
        overTaskId,
        placement,
      });
    },
    [setDragState],
  );

  useEffect(() => {
    const handlePointerMove = (event: PointerEvent) => {
      const pressedTask = pressedTaskRef.current;
      if (!pressedTask) {
        return;
      }

      const movedFar =
        Math.abs(event.clientX - pressedTask.startX) >
          getPointerCancelDistance(pressedTask.pointerType) ||
        Math.abs(event.clientY - pressedTask.startY) >
          getPointerCancelDistance(pressedTask.pointerType);

      if (!activeDragRef.current && movedFar) {
        clearPressState();
        return;
      }

      if (activeDragRef.current) {
        event.preventDefault();
        updateDragTarget(event.clientX, event.clientY);
      }
    };

    const handlePointerEnd = () => {
      if (activeDragRef.current) {
        moveTaskToPosition(
          activeDragRef.current.listId,
          activeDragRef.current.taskId,
          activeDragRef.current.overTaskId,
          activeDragRef.current.placement,
        );
      }

      setDragState(null);
      clearPressState();
    };

    window.addEventListener("pointermove", handlePointerMove, {
      passive: false,
    });
    window.addEventListener("pointerup", handlePointerEnd);
    window.addEventListener("pointercancel", handlePointerEnd);

    return () => {
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", handlePointerEnd);
      window.removeEventListener("pointercancel", handlePointerEnd);
    };
  }, [moveTaskToPosition, setDragState, updateDragTarget]);

  const handleTaskPointerDown = (
    event: ReactPointerEvent<HTMLButtonElement>,
    listId: number,
    taskId: number,
  ) => {
    event.preventDefault();
    clearPressState();
    pressedTaskRef.current = {
      listId,
      taskId,
      startX: event.clientX,
      startY: event.clientY,
      pointerType: event.pointerType,
    };

    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // Some browsers can reject pointer capture for synthetic edge cases.
    }

    setHoldHintTaskId(taskId);
    holdTimerRef.current = window.setTimeout(() => {
      if (!pressedTaskRef.current || pressedTaskRef.current.taskId !== taskId) {
        return;
      }

      setDragState({
        listId,
        taskId,
        overTaskId: taskId,
        placement: "below",
      });
      setHoldHintTaskId(null);
    }, HOLD_TO_REORDER_MS);
  };

  return (
    <Box
      minH="100vh"
      py={{ base: 8, md: 16 }}
      bgGradient="linear(to-br, #0f172a 0%, #111827 55%, #0b1120 100%)"
    >
      <Container maxW="2xl">
        <Card
          bg={cardBg}
          borderRadius={{ base: "xl", md: "2xl" }}
          borderWidth="1px"
          borderColor={cardBorder}
          boxShadow="0 28px 64px rgba(2, 6, 23, 0.34)"
          backdropFilter="blur(18px)"
        >
          <CardBody p={{ base: 4, sm: 5, md: 8 }}>
            <Stack spacing={{ base: 5, md: 6 }}>
              <Box>
                <Heading size={{ base: "md", md: "lg" }}>
                  My To-Do Lists
                </Heading>
                <Text mt={2} color="gray.500">
                  Create multiple lists and keep old ones below.
                </Text>
              </Box>

              <form onSubmit={handleCreateList}>
                <Stack direction={{ base: "column", sm: "row" }} spacing={3}>
                  <Input
                    placeholder="Create new list (example: Monday Plan)"
                    value={newListTitle}
                    onChange={(event) => setNewListTitle(event.target.value)}
                    size="lg"
                  />
                  <Button
                    type="submit"
                    colorScheme="blue"
                    px={8}
                    w={{ base: "full", sm: "auto" }}
                  >
                    New List
                  </Button>
                </Stack>
              </form>

              <Flex justify="space-between" align="center" wrap="wrap" gap={2}>
                <Tag colorScheme="blue" px={3} py={1}>
                  {lists.length} lists
                </Tag>
                <Tag colorScheme="green" px={3} py={1}>
                  {totalCompleted} completed
                </Tag>
                <Tag colorScheme="purple" px={3} py={1}>
                  {totalTasks} tasks
                </Tag>
              </Flex>

              <Divider />

              <Stack spacing={3}>
                {lists.length === 0 ? (
                  <Text color="gray.500">
                    No lists yet. Create your first list above.
                  </Text>
                ) : (
                  lists.map((list, index) => {
                    const isFocusedList = index === 0;
                    const isOpen =
                      isFocusedList || Boolean(expandedLists[list.id]);

                    return (
                      <SlideFade
                        key={list.id}
                        in={true}
                        offsetY={12}
                        transition={{ enter: { duration: 0.2 + index * 0.05 } }}
                      >
                        <Box
                          borderWidth="1px"
                          borderRadius="xl"
                          p={{ base: 3.5, sm: 4 }}
                          bg={isFocusedList ? focusedSectionBg : sectionBg}
                          borderColor={
                            isFocusedList ? focusedSectionBorder : sectionBorder
                          }
                          boxShadow={
                            isFocusedList ? focusedListShadow : listShadow
                          }
                          transition="all 0.25s ease"
                        >
                          <Stack
                            spacing={3}
                            mb={3}
                            cursor={isFocusedList ? "default" : "pointer"}
                            onClick={() => toggleList(list.id, isFocusedList)}
                          >
                            <Flex
                              justify="space-between"
                              align="center"
                              gap={2}
                            >
                              <HStack spacing={2} minW={0}>
                                {!isFocusedList &&
                                  (isOpen ? (
                                    <ChevronDownIcon />
                                  ) : (
                                    <ChevronRightIcon />
                                  ))}
                                <Heading size="sm" noOfLines={1}>
                                  {list.title}
                                </Heading>
                              </HStack>
                              <IconButton
                                aria-label="Delete list"
                                icon={<DeleteIcon />}
                                variant="ghost"
                                colorScheme="red"
                                size="sm"
                                onClick={(event) => {
                                  event.stopPropagation();
                                  deleteList(list.id);
                                }}
                              />
                            </Flex>

                            <Flex gap={2} wrap="wrap">
                              <Tag size="sm" colorScheme="gray">
                                {formatDateLabel(list.createdAt)}
                              </Tag>
                              <Tag
                                size="sm"
                                colorScheme={isFocusedList ? "teal" : "gray"}
                              >
                                {list.todos.length} tasks
                              </Tag>
                            </Flex>
                          </Stack>

                          <Collapse in={isOpen} animateOpacity>
                            <Stack spacing={4}>
                              <Box
                                p={{ base: 3, sm: 0 }}
                                borderWidth={{ base: "1px", sm: "0px" }}
                                borderColor={inputPanelBorder}
                                borderRadius="xl"
                                bg={{ base: inputPanelBg, sm: "transparent" }}
                              >
                                <Stack
                                  direction={{ base: "column", sm: "row" }}
                                  spacing={2.5}
                                >
                                  <Input
                                    placeholder="Add a task to this list..."
                                    value={draftTasks[list.id] ?? ""}
                                    onChange={(event) =>
                                      setDraftTask(list.id, event.target.value)
                                    }
                                    onKeyDown={(event) => {
                                      if (event.key === "Enter") {
                                        event.preventDefault();
                                        addTaskToList(list.id);
                                      }
                                    }}
                                    size="md"
                                  />
                                  <Button
                                    colorScheme="blue"
                                    onClick={() => addTaskToList(list.id)}
                                    w={{ base: "full", sm: "auto" }}
                                    minW={{ sm: "5.5rem" }}
                                  >
                                    Add
                                  </Button>
                                </Stack>
                              </Box>

                              {list.todos.length === 0 ? (
                                <Text color={mutedText} fontSize="sm">
                                  No tasks yet in this list.
                                </Text>
                              ) : (
                                <Stack spacing={3}>
                                  <Text fontSize="xs" color={mutedText}>
                                    Press and hold the grip, then drag to
                                    reorder.
                                  </Text>
                                  {list.todos.map((todo) => {
                                    const isEditing =
                                      editingTasks[todo.id] !== undefined;
                                    const isDraggedTask =
                                      activeDrag?.taskId === todo.id;
                                    const isDropTarget =
                                      activeDrag?.overTaskId === todo.id;

                                    return (
                                      <MotionBox
                                        key={todo.id}
                                        layout="position"
                                        initial={false}
                                        position="relative"
                                        _before={
                                          isDropTarget &&
                                          activeDrag?.placement === "above"
                                            ? {
                                                content: '""',
                                                position: "absolute",
                                                left: 3,
                                                right: 3,
                                                top: "-6px",
                                                borderTop: "3px solid",
                                                borderColor: dragBorder,
                                                borderRadius: "full",
                                              }
                                            : undefined
                                        }
                                        _after={
                                          isDropTarget &&
                                          activeDrag?.placement === "below"
                                            ? {
                                                content: '""',
                                                position: "absolute",
                                                left: 3,
                                                right: 3,
                                                bottom: "-6px",
                                                borderTop: "3px solid",
                                                borderColor: dragBorder,
                                                borderRadius: "full",
                                              }
                                            : undefined
                                        }
                                      >
                                        <Flex
                                          data-task-id={todo.id}
                                          data-list-id={list.id}
                                          borderWidth="1px"
                                          borderColor={
                                            isDraggedTask ? dragBorder : taskBorder
                                          }
                                          borderRadius="xl"
                                          p={{ base: 3, sm: 2.5 }}
                                          direction={{ base: "column", sm: "row" }}
                                          align={{ base: "stretch", sm: "flex-start" }}
                                          justify="space-between"
                                          bg={taskBg}
                                          gap={{ base: 3, sm: 2.5 }}
                                          opacity={isDraggedTask ? 0.98 : 1}
                                          transition="transform 0.16s ease, background 0.16s ease, border-color 0.16s ease, box-shadow 0.16s ease"
                                          transform={
                                            isDraggedTask ? "translateY(-2px)" : undefined
                                          }
                                          boxShadow={
                                            isDraggedTask ? dragShadow : taskShadow
                                          }
                                          style={{
                                            userSelect:
                                              activeDrag ||
                                              holdHintTaskId === todo.id
                                                ? "none"
                                                : "auto",
                                            WebkitUserSelect:
                                              activeDrag ||
                                              holdHintTaskId === todo.id
                                                ? "none"
                                                : "auto",
                                            WebkitTouchCallout: "none",
                                          }}
                                        >
                                          <Flex
                                            flex="1"
                                            minW={0}
                                            align="flex-start"
                                            gap={2}
                                          >
                                            <IconButton
                                              aria-label="Reorder task"
                                              icon={<DragHandleIcon />}
                                              variant="ghost"
                                              size="sm"
                                              flexShrink={0}
                                              color={
                                                holdHintTaskId === todo.id ||
                                                isDraggedTask
                                                  ? dragHandleActiveColor
                                                  : dragHandleColor
                                              }
                                              _hover={{ color: dragHandleActiveColor }}
                                              _active={{
                                                bg: "transparent",
                                                transform: "scale(0.96)",
                                              }}
                                              onPointerDown={(event) =>
                                                handleTaskPointerDown(
                                                  event,
                                                  list.id,
                                                  todo.id,
                                                )
                                              }
                                              onContextMenu={(event) =>
                                                event.preventDefault()
                                              }
                                              sx={{ touchAction: "none" }}
                                            />

                                            <Box flex="1" minW={0}>
                                              {isEditing ? (
                                                <Input
                                                  value={
                                                    editingTasks[todo.id] ?? ""
                                                  }
                                                  onChange={(event) =>
                                                    setEditingTaskValue(
                                                      todo.id,
                                                      event.target.value,
                                                    )
                                                  }
                                                  onKeyDown={(event) => {
                                                    if (event.key === "Enter") {
                                                      event.preventDefault();
                                                      saveTaskEdit(
                                                        list.id,
                                                        todo.id,
                                                      );
                                                    }

                                                    if (event.key === "Escape") {
                                                      event.preventDefault();
                                                      cancelEditingTask(todo.id);
                                                    }
                                                  }}
                                                  autoFocus
                                                />
                                              ) : (
                                                <Checkbox
                                                  isChecked={todo.completed}
                                                  onChange={() =>
                                                    toggleTask(list.id, todo.id)
                                                  }
                                                  colorScheme="green"
                                                >
                                                  <Text
                                                    as={
                                                      todo.completed
                                                        ? "s"
                                                        : "span"
                                                    }
                                                    color={
                                                      todo.completed
                                                        ? mutedText
                                                        : taskText
                                                    }
                                                    pr={1}
                                                    lineHeight="tall"
                                                  >
                                                    {todo.text}
                                                  </Text>
                                                </Checkbox>
                                              )}
                                            </Box>
                                          </Flex>

                                          <Flex
                                            gap={2}
                                            align="center"
                                            justify={{ base: "flex-end", sm: "flex-start" }}
                                            flexShrink={0}
                                            wrap="wrap"
                                            w={{ base: "full", sm: "auto" }}
                                            pt={{ base: 2.5, sm: 0 }}
                                            borderTopWidth={{ base: "1px", sm: "0px" }}
                                            borderColor={taskBorder}
                                          >
                                            {isEditing ? (
                                              <>
                                                <IconButton
                                                  aria-label="Delete task"
                                                  icon={<DeleteIcon />}
                                                  variant="ghost"
                                                  colorScheme="red"
                                                  size="sm"
                                                  onClick={() =>
                                                    deleteTask(list.id, todo.id)
                                                  }
                                                />
                                                <Button
                                                  size="sm"
                                                  variant="ghost"
                                                  colorScheme="green"
                                                  leftIcon={<CheckIcon />}
                                                  onClick={() =>
                                                    saveTaskEdit(
                                                      list.id,
                                                      todo.id,
                                                    )
                                                  }
                                                >
                                                  Save
                                                </Button>
                                                <Button
                                                  size="sm"
                                                  variant="ghost"
                                                  leftIcon={<SmallCloseIcon />}
                                                  onClick={() =>
                                                    cancelEditingTask(todo.id)
                                                  }
                                                >
                                                  Cancel
                                                </Button>
                                              </>
                                            ) : (
                                              <>
                                                <IconButton
                                                  aria-label="Delete task"
                                                  icon={<DeleteIcon />}
                                                  variant="ghost"
                                                  colorScheme="red"
                                                  size="sm"
                                                  onClick={() =>
                                                    deleteTask(list.id, todo.id)
                                                  }
                                                />
                                                <Button
                                                  size="sm"
                                                  variant="ghost"
                                                  colorScheme="blue"
                                                  onClick={() =>
                                                    startEditingTask(
                                                      todo.id,
                                                      todo.text,
                                                    )
                                                  }
                                                >
                                                  Edit
                                                </Button>
                                              </>
                                            )}
                                          </Flex>
                                        </Flex>
                                      </MotionBox>
                                    );
                                  })}
                                </Stack>
                              )}
                            </Stack>
                          </Collapse>

                          {!isOpen && (
                            <Text fontSize="sm" color={mutedText}>
                              Hidden. Tap to expand this list.
                            </Text>
                          )}
                        </Box>
                      </SlideFade>
                    );
                  })
                )}
              </Stack>
            </Stack>
          </CardBody>
        </Card>
      </Container>
    </Box>
  );
};

export default App;
