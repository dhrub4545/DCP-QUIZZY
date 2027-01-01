import React, { useState, useMemo } from 'react';
import {
  Modal,
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  ScrollView,
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import {
  BookmarkPlus,
  Check,
  Plus,
  X,
  FolderPlus,
  Trash2,
} from 'lucide-react-native';
import { useTheme } from '../context/ThemeContext';
import {
  createCollectionApi,
  addQuestionToCollectionApi,
  removeQuestionFromCollectionApi,
  deleteCollectionApi,
} from '../services/api';

const COLLECTION_COLORS = ['#6366f1', '#8b5cf6', '#ec4899', '#10b981', '#0ea5e9', '#f59e0b'];
const DEFAULT_MAX_COLLECTIONS = 10;

export function isQuestionInCollection(collection, ref) {
  if (!collection || !Array.isArray(collection.items) || !ref?.quizId) return false;
  return collection.items.some((it) => {
    if (String(it.quizId) !== String(ref.quizId)) return false;
    if (ref.questionId && it.questionId) {
      return String(it.questionId) === String(ref.questionId);
    }
    if (
      ref.questionIndex !== null &&
      ref.questionIndex !== undefined &&
      it.questionIndex !== null &&
      it.questionIndex !== undefined
    ) {
      return Number(it.questionIndex) === Number(ref.questionIndex);
    }
    return false;
  });
}

export default function SaveToCollectionModal({
  visible,
  questionRef,
  questionLabel,
  collections = [],
  maxCollections = DEFAULT_MAX_COLLECTIONS,
  loading = false,
  onClose,
  onCollectionsChange,
}) {
  const { isGlass } = useTheme();
  const styles = useMemo(() => createStyles(isGlass), [isGlass]);

  const [newName, setNewName] = useState('');
  const [selectedColor, setSelectedColor] = useState(COLLECTION_COLORS[0]);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [creating, setCreating] = useState(false);
  const [busyId, setBusyId] = useState(null);

  const isLimitReached = collections.length >= maxCollections;

  const updateCollectionInList = (updatedCol) => {
    if (!onCollectionsChange || !updatedCol) return;
    const id = String(updatedCol.id || updatedCol._id);
    const exists = collections.some((c) => String(c.id || c._id) === id);
    if (exists) {
      onCollectionsChange(collections.map((c) => (String(c.id || c._id) === id ? updatedCol : c)));
    } else {
      onCollectionsChange([updatedCol, ...collections]);
    }
  };

  const handleToggleItem = async (col) => {
    if (!questionRef || !questionRef.quizId) {
      Alert.alert('Cannot Save', 'Unable to identify this question source.');
      return;
    }
    const colId = String(col.id || col._id);
    if (busyId === colId) return;

    const alreadySaved = isQuestionInCollection(col, questionRef);
    try {
      setBusyId(colId);
      const res = alreadySaved
        ? await removeQuestionFromCollectionApi(colId, questionRef)
        : await addQuestionToCollectionApi(colId, questionRef);

      if (res && res.collection) {
        updateCollectionInList(res.collection);
      }
    } catch (err) {
      Alert.alert(
        'Collection Error',
        err.response?.data?.message || err.message || 'Could not update collection.'
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleCreateCollection = async () => {
    const trimmed = newName.trim();
    if (!trimmed) {
      Alert.alert('Name Required', 'Please enter a collection name.');
      return;
    }
    if (isLimitReached) {
      Alert.alert(
        'Limit Reached',
        `You can create up to ${maxCollections} collections. Delete one first to add a new collection.`
      );
      return;
    }

    try {
      setCreating(true);
      const res = await createCollectionApi({ name: trimmed, color: selectedColor });
      if (!res || !res.collection) {
        throw new Error(res?.message || 'Failed to create collection.');
      }

      let finalCol = res.collection;

      // Auto-add the current question right after creating the collection
      if (questionRef && questionRef.quizId) {
        try {
          const addRes = await addQuestionToCollectionApi(finalCol.id || finalCol._id, questionRef);
          if (addRes && addRes.collection) {
            finalCol = addRes.collection;
          }
        } catch (addErr) {
          // Keep newly created collection even if adding fails
          console.warn('Auto-add question warning:', addErr.message);
        }
      }

      updateCollectionInList(finalCol);
      setNewName('');
      setShowCreateForm(false);
    } catch (err) {
      Alert.alert(
        'Create Collection',
        err.response?.data?.message || err.message || 'Could not create collection.'
      );
    } finally {
      setCreating(false);
    }
  };

  const handleDeleteCollection = (col) => {
    const colId = String(col.id || col._id);
    Alert.alert(
      'Delete Collection',
      `Delete "${col.name}"? Your saved question references inside this collection will be removed.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              setBusyId(colId);
              await deleteCollectionApi(colId);
              if (onCollectionsChange) {
                onCollectionsChange(collections.filter((c) => String(c.id || c._id) !== colId));
              }
            } catch (err) {
              Alert.alert(
                'Delete Error',
                err.response?.data?.message || err.message || 'Failed to delete collection.'
              );
            } finally {
              setBusyId(null);
            }
          },
        },
      ]
    );
  };

  if (!visible) return null;

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={styles.overlay}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <TouchableOpacity style={styles.backdropTap} activeOpacity={1} onPress={onClose} />

        <View style={styles.sheet}>
          <View style={styles.handle} />

          {/* Header */}
          <View style={styles.header}>
            <View style={{ flex: 1, marginRight: 10 }}>
              <View style={styles.titleRow}>
                <BookmarkPlus size={16} color={isGlass ? '#4f46e5' : '#818cf8'} />
                <Text style={styles.title}>
                  {questionRef ? 'Save to Collection' : 'Manage Collections'}
                </Text>
                <View style={styles.limitBadge}>
                  <Text style={styles.limitBadgeText}>
                    {collections.length}/{maxCollections}
                  </Text>
                </View>
              </View>
              <Text style={styles.subtitle} numberOfLines={1}>
                {questionLabel || 'Organize your high-yield MCQs (max 10 collections)'}
              </Text>
            </View>

            <TouchableOpacity style={styles.closeBtn} onPress={onClose} activeOpacity={0.7}>
              <X size={17} color={isGlass ? '#475569' : '#cbd5e1'} />
            </TouchableOpacity>
          </View>

          {/* Collections List */}
          <ScrollView style={styles.listScroll} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
            {loading ? (
              <View style={styles.centerBox}>
                <ActivityIndicator size="small" color={isGlass ? '#4f46e5' : '#818cf8'} />
                <Text style={styles.emptyText}>Loading your collections...</Text>
              </View>
            ) : collections.length === 0 ? (
              <View style={styles.centerBox}>
                <FolderPlus size={28} color={isGlass ? '#94a3b8' : '#475569'} />
                <Text style={styles.emptyTitle}>No Collections Yet</Text>
                <Text style={styles.emptyText}>
                  Create your first collection below to save this question!
                </Text>
              </View>
            ) : (
              collections.map((col) => {
                const colId = String(col.id || col._id);
                const saved = questionRef ? isQuestionInCollection(col, questionRef) : false;
                const isBusy = busyId === colId;
                const accent = col.color || '#6366f1';

                return (
                  <TouchableOpacity
                    key={colId}
                    style={[
                      styles.colRow,
                      saved && { borderColor: accent, backgroundColor: isGlass ? `${accent}12` : `${accent}22` },
                    ]}
                    activeOpacity={0.75}
                    disabled={isBusy || !questionRef}
                    onPress={() => (questionRef ? handleToggleItem(col) : null)}
                  >
                    <View style={[styles.colorDot, { backgroundColor: accent }]} />

                    <View style={{ flex: 1 }}>
                      <Text style={styles.colName} numberOfLines={1}>
                        {col.name}
                      </Text>
                      <Text style={styles.colMeta}>
                        {col.itemCount || col.items?.length || 0} saved {(col.itemCount || col.items?.length || 0) === 1 ? 'question' : 'questions'}
                      </Text>
                    </View>

                    {questionRef ? (
                      <View
                        style={[
                          styles.checkCircle,
                          saved && { backgroundColor: accent, borderColor: accent },
                        ]}
                      >
                        {isBusy ? (
                          <ActivityIndicator size="small" color={saved ? '#fff' : accent} />
                        ) : saved ? (
                          <Check size={13} color="#ffffff" strokeWidth={3} />
                        ) : (
                          <Plus size={13} color={isGlass ? '#64748b' : '#94a3b8'} />
                        )}
                      </View>
                    ) : (
                      <TouchableOpacity
                        style={styles.deleteBtn}
                        onPress={() => handleDeleteCollection(col)}
                        disabled={isBusy}
                        hitSlop={8}
                      >
                        {isBusy ? (
                          <ActivityIndicator size="small" color="#ef4444" />
                        ) : (
                          <Trash2 size={15} color="#ef4444" />
                        )}
                      </TouchableOpacity>
                    )}
                  </TouchableOpacity>
                );
              })
            )}
          </ScrollView>

          {/* Inline Create New Collection Section */}
          <View style={styles.createSection}>
            {!showCreateForm ? (
              <TouchableOpacity
                style={[styles.newColBtn, isLimitReached && styles.newColBtnDisabled]}
                activeOpacity={0.8}
                disabled={isLimitReached}
                onPress={() => setShowCreateForm(true)}
              >
                <FolderPlus size={16} color={isLimitReached ? '#94a3b8' : '#ffffff'} />
                <Text style={[styles.newColBtnText, isLimitReached && { color: '#94a3b8' }]}>
                  {isLimitReached
                    ? `Maximum Limit Reached (${maxCollections}/${maxCollections})`
                    : 'Create New Collection'}
                </Text>
              </TouchableOpacity>
            ) : (
              <View style={styles.createForm}>
                <TextInput
                  style={styles.input}
                  placeholder="Collection name (e.g. Revision, Hard MCQs)..."
                  placeholderTextColor={isGlass ? '#94a3b8' : '#64748b'}
                  value={newName}
                  onChangeText={setNewName}
                  maxLength={60}
                  autoFocus
                />

                <View style={styles.colorRow}>
                  {COLLECTION_COLORS.map((hex) => (
                    <TouchableOpacity
                      key={hex}
                      style={[
                        styles.colorSwatch,
                        { backgroundColor: hex },
                        selectedColor === hex && styles.colorSwatchActive,
                      ]}
                      onPress={() => setSelectedColor(hex)}
                      activeOpacity={0.8}
                    >
                      {selectedColor === hex ? <Check size={12} color="#fff" strokeWidth={3} /> : null}
                    </TouchableOpacity>
                  ))}
                </View>

                <View style={styles.formBtnRow}>
                  <TouchableOpacity
                    style={styles.cancelBtn}
                    onPress={() => {
                      setShowCreateForm(false);
                      setNewName('');
                    }}
                  >
                    <Text style={styles.cancelBtnText}>Cancel</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[styles.submitBtn, creating && { opacity: 0.7 }]}
                    disabled={creating}
                    onPress={handleCreateCollection}
                  >
                    {creating ? (
                      <ActivityIndicator size="small" color="#ffffff" />
                    ) : (
                      <Text style={styles.submitBtnText}>
                        {questionRef ? 'Create & Save' : 'Create'}
                      </Text>
                    )}
                  </TouchableOpacity>
                </View>
              </View>
            )}
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const createStyles = (isGlass) => StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: isGlass ? 'rgba(15, 23, 42, 0.38)' : 'rgba(2, 6, 23, 0.72)',
  },
  backdropTap: {
    flex: 1,
  },
  sheet: {
    backgroundColor: isGlass ? '#ffffff' : '#0d1322',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: Platform.OS === 'ios' ? 28 : 18,
    maxHeight: '78%',
    borderTopWidth: 1,
    borderColor: isGlass ? '#e2e8f0' : 'rgba(255, 255, 255, 0.12)',
  },
  handle: {
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: isGlass ? '#cbd5e1' : '#334155',
    alignSelf: 'center',
    marginBottom: 12,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: isGlass ? '#e2e8f0' : 'rgba(255, 255, 255, 0.08)',
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  title: {
    fontSize: 16.5,
    fontWeight: '800',
    color: isGlass ? '#0f172a' : '#f8fafc',
  },
  limitBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
    backgroundColor: isGlass ? 'rgba(79, 70, 229, 0.1)' : 'rgba(129, 140, 248, 0.16)',
  },
  limitBadgeText: {
    fontSize: 10.5,
    fontWeight: '800',
    color: isGlass ? '#4f46e5' : '#a5b4fc',
  },
  subtitle: {
    fontSize: 11.5,
    color: isGlass ? '#64748b' : '#94a3b8',
    marginTop: 2,
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: isGlass ? '#f1f5f9' : '#161f32',
    borderWidth: 1,
    borderColor: isGlass ? '#e2e8f0' : 'rgba(255, 255, 255, 0.1)',
  },
  listScroll: {
    marginTop: 12,
    maxHeight: 280,
  },
  centerBox: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 26,
    gap: 6,
  },
  emptyTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: isGlass ? '#334155' : '#cbd5e1',
  },
  emptyText: {
    fontSize: 12,
    color: isGlass ? '#64748b' : '#94a3b8',
    textAlign: 'center',
  },
  colRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingHorizontal: 12,
    paddingVertical: 11,
    borderRadius: 14,
    marginBottom: 8,
    backgroundColor: isGlass ? '#f8fafc' : '#161f32',
    borderWidth: 1,
    borderColor: isGlass ? '#e2e8f0' : 'rgba(255, 255, 255, 0.08)',
  },
  colorDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
  },
  colName: {
    fontSize: 14,
    fontWeight: '700',
    color: isGlass ? '#0f172a' : '#f8fafc',
  },
  colMeta: {
    fontSize: 11,
    color: isGlass ? '#64748b' : '#94a3b8',
    marginTop: 1,
  },
  checkCircle: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: isGlass ? '#ffffff' : '#0f172a',
    borderWidth: 1.5,
    borderColor: isGlass ? '#cbd5e1' : '#334155',
  },
  deleteBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: isGlass ? 'rgba(239, 68, 68, 0.08)' : 'rgba(239, 68, 68, 0.14)',
  },
  createSection: {
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: isGlass ? '#e2e8f0' : 'rgba(255, 255, 255, 0.08)',
  },
  newColBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: isGlass ? '#4f46e5' : '#6366f1',
    paddingVertical: 12,
    borderRadius: 14,
  },
  newColBtnDisabled: {
    backgroundColor: isGlass ? '#e2e8f0' : '#1e293b',
  },
  newColBtnText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#ffffff',
  },
  createForm: {
    gap: 10,
  },
  input: {
    backgroundColor: isGlass ? '#f1f5f9' : '#161f32',
    borderWidth: 1,
    borderColor: isGlass ? '#cbd5e1' : 'rgba(255, 255, 255, 0.14)',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13.5,
    color: isGlass ? '#0f172a' : '#f8fafc',
  },
  colorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  colorSwatch: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  colorSwatchActive: {
    borderWidth: 2,
    borderColor: isGlass ? '#0f172a' : '#ffffff',
  },
  formBtnRow: {
    flexDirection: 'row',
    gap: 10,
  },
  cancelBtn: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: 12,
    alignItems: 'center',
    backgroundColor: isGlass ? '#f1f5f9' : '#1e293b',
  },
  cancelBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: isGlass ? '#475569' : '#cbd5e1',
  },
  submitBtn: {
    flex: 2,
    paddingVertical: 11,
    borderRadius: 12,
    alignItems: 'center',
    backgroundColor: isGlass ? '#4f46e5' : '#6366f1',
  },
  submitBtnText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#ffffff',
  },
});
