import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../api';
import { useAuth } from '../context/AuthContext';
import { KBDocument, KBSearchResultItem } from '../types';
import { 
  BookOpen, Upload, Plus, Trash2, Search, FileText, 
  CheckCircle2, Clock, AlertCircle, Sparkles, X, ChevronRight 
} from 'lucide-react';
import { format } from 'date-fns';

export const KnowledgeBasePage: React.FC = () => {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<KBSearchResultItem[]>([]);
  const [isSearching, setIsSearching] = useState(false);

  // Modals
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [viewingDoc, setViewingDoc] = useState<KBDocument | null>(null);

  // Form states
  const [newTitle, setNewTitle] = useState('');
  const [newContent, setNewContent] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const { data: documents = [], isLoading } = useQuery({
    queryKey: ['kb-documents'],
    queryFn: () => api.getKBDocuments(),
    refetchInterval: (query) => {
      const anyProcessing = query.state.data?.some(d => d.status === 'processing');
      return anyProcessing ? 3000 : 15000;
    },
  });

  const deleteDocMutation = useMutation({
    mutationFn: (id: string) => api.deleteKBDocument(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['kb-documents'] });
      if (viewingDoc) setViewingDoc(null);
    },
  });

  const uploadDocMutation = useMutation({
    mutationFn: async () => {
      const formData = new FormData();
      if (selectedFile) {
        formData.append('file', selectedFile);
        if (newTitle) formData.append('title', newTitle);
      } else if (newTitle && newContent) {
        formData.append('title', newTitle);
        formData.append('content', newContent);
      }
      return api.createKBDocument(formData);
    },
    onSuccess: () => {
      setShowUploadModal(false);
      setShowCreateModal(false);
      setNewTitle('');
      setNewContent('');
      setSelectedFile(null);
      setFormError(null);
      queryClient.invalidateQueries({ queryKey: ['kb-documents'] });
    },
    onError: (err: any) => {
      setFormError(err.response?.data?.detail || 'Failed to create document.');
    },
  });

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;
    setIsSearching(true);
    try {
      const results = await api.searchKB(searchQuery.trim());
      setSearchResults(results);
    } catch {
      setSearchResults([]);
    } finally {
      setIsSearching(false);
    }
  };

  const [docViewerError, setDocViewerError] = useState<string | null>(null);

  const handleOpenDocViewer = async (doc: KBDocument) => {
    setDocViewerError(null);
    try {
      const fullDoc = await api.getKBDocument(doc.id);
      setViewingDoc(fullDoc);
    } catch {
      setViewingDoc(doc);
      setDocViewerError('Could not load document content. Please try again.');
    }
  };

  const isAdmin = user?.role === 'admin';

  return (
    <div className="space-y-6">
      
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Knowledge Base & Smart Search
          </h1>
          <p className="text-xs text-slate-500 font-medium mt-0.5">
            Support documents indexed to power AI-assisted customer replies
          </p>
        </div>

        {isAdmin && (
          <div className="flex items-center gap-2">
            <button
              onClick={() => { setShowUploadModal(true); setFormError(null); }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 transition-all shadow-sm"
            >
              <Upload className="w-3.5 h-3.5 text-emerald-600" />
              <span>Upload Document</span>
            </button>

            <button
              onClick={() => { setShowCreateModal(true); setFormError(null); }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-bold bg-slate-900 hover:bg-slate-800 text-white transition-all shadow-sm"
            >
              <Plus className="w-3.5 h-3.5 text-[#d4f867]" />
              <span>New Article</span>
            </button>
          </div>
        )}
      </div>

      {/* 2-Column Layout: Left = Documents List, Right = Test Retrieval Sandbox */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        
        {/* Left Column: Documents List (7 cols) */}
        <div className="lg:col-span-7 bg-white rounded-[28px] p-5 sm:p-6 border border-slate-200/80 shadow-[0_8px_30px_rgb(0,0,0,0.03)] space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <h2 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
              Indexed Documents ({documents.length})
            </h2>
            <span className="text-[11px] text-slate-400 font-medium">Search-Optimized AI Index</span>
          </div>

          <div className="divide-y divide-slate-100">
            {isLoading ? (
              <div className="py-8 text-center text-xs text-slate-400">Loading documents...</div>
            ) : documents.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-400">No knowledge base documents found.</div>
            ) : (
              documents.map((doc) => (
                <div
                  key={doc.id}
                  className="py-3.5 flex items-center justify-between gap-3 hover:bg-slate-50/70 p-2 rounded-2xl transition-colors cursor-pointer group"
                  onClick={() => handleOpenDocViewer(doc)}
                >
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-2xl bg-emerald-50 text-emerald-700 flex items-center justify-center flex-shrink-0">
                      <FileText className="w-4 h-4" />
                    </div>
                    <div>
                      <p className="text-xs font-bold text-slate-900 group-hover:text-emerald-700 transition-colors">
                        {doc.title}
                      </p>
                      <p className="text-[10px] text-slate-400 mt-0.5">
                        {doc.chunk_count} indexed sections • {format(new Date(doc.created_at), 'MMM d, yyyy')} • Type: {doc.source_type}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    {doc.status === 'ready' ? (
                      <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                        <CheckCircle2 className="w-3 h-3" /> Ready
                      </span>
                    ) : doc.status === 'processing' ? (
                      <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-amber-700 bg-amber-50 px-2 py-0.5 rounded-full border border-amber-200 animate-pulse">
                        <Clock className="w-3 h-3" /> Indexing...
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-red-700 bg-red-50 px-2 py-0.5 rounded-full border border-red-200">
                        <AlertCircle className="w-3 h-3" /> Failed
                      </span>
                    )}

                    {isAdmin && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          if (confirm(`Delete "${doc.title}" and its indexed sections?`)) {
                            deleteDocMutation.mutate(doc.id);
                          }
                        }}
                        className="p-1.5 text-slate-400 hover:text-red-600 rounded-full hover:bg-slate-200 transition-colors"
                        title="Delete document"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Right Column: Test Retrieval Sandbox (5 cols) */}
        <div className="lg:col-span-5 bg-[#0c110f] text-white rounded-[28px] p-5 sm:p-6 border border-emerald-950/30 shadow-xl space-y-4">
          <div className="flex items-center gap-2 border-b border-white/10 pb-3">
            <div className="w-6 h-6 rounded-full bg-[#10b981] flex items-center justify-center text-slate-950">
              <Search className="w-3.5 h-3.5" />
            </div>
            <div>
              <h2 className="text-xs font-bold text-white tracking-wide">Test Knowledge Search (AI Search)</h2>
              <p className="text-[10px] text-slate-400">Test how the AI retrieves answers for customer questions</p>
            </div>
          </div>

          <form onSubmit={handleSearch} className="space-y-2">
            <div className="relative">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="e.g. How do I get a refund on an annual plan?"
                className="w-full px-4 py-2.5 rounded-full text-xs bg-white/10 border border-white/20 text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#10b981]"
              />
            </div>
            <button
              type="submit"
              disabled={isSearching || !searchQuery.trim()}
              className="w-full py-2 px-4 rounded-full text-xs font-bold bg-[#10b981] hover:bg-[#059669] text-slate-950 transition-all shadow-md shadow-emerald-500/20 disabled:opacity-50"
            >
              {isSearching ? 'Searching Knowledge...' : 'Search with AI'}
            </button>
          </form>

          {/* Search Results */}
          <div className="space-y-3 pt-2">
            {searchResults.length > 0 ? (
              searchResults.map((res, i) => (
                <div key={i} className="p-3 rounded-2xl bg-white/5 border border-white/10 space-y-1.5 text-xs">
                  <div className="flex items-center justify-between font-bold text-white">
                    <span className="text-[#10b981] truncate max-w-[200px]">{res.document_title}</span>
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-[#d4f867]/20 text-[#d4f867]">
                      {Math.round(res.similarity * 100)}% Match
                    </span>
                  </div>
                  <p className="text-slate-300 text-[11px] leading-relaxed line-clamp-3">
                    {res.content}
                  </p>
                </div>
              ))
            ) : searchQuery && !isSearching ? (
              <p className="text-xs text-slate-400 text-center py-4">No matching knowledge articles found.</p>
            ) : null}
          </div>
        </div>

      </div>

      {/* DRAWER / MODAL: VIEW DOCUMENT FULL CONTENT */}
      {viewingDoc && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-[28px] p-6 max-w-2xl w-full max-h-[80vh] flex flex-col shadow-2xl border border-slate-200">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100">
              <div>
                <h3 className="text-base font-bold text-slate-900">{viewingDoc.title}</h3>
                <p className="text-xs text-slate-400 mt-0.5">{viewingDoc.chunk_count} sections indexed</p>
              </div>
              <button
                onClick={() => { setViewingDoc(null); setDocViewerError(null); }}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto py-4 text-xs sm:text-sm text-slate-700 whitespace-pre-wrap leading-relaxed">
              {docViewerError ? (
                <div className="p-3.5 rounded-2xl bg-red-50 border border-red-200 text-red-700 text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 flex-shrink-0" />
                  <span>{docViewerError}</span>
                </div>
              ) : (
                viewingDoc.content || 'Content loading...'
              )}
            </div>
            <div className="pt-3 border-t border-slate-100 flex justify-end">
              <button
                onClick={() => { setViewingDoc(null); setDocViewerError(null); }}
                className="px-5 py-2 rounded-full text-xs font-semibold bg-slate-900 text-white hover:bg-slate-800 transition-colors"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: UPLOAD FILE (.TXT, .MD, .PDF) */}
      {showUploadModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-[28px] p-6 max-w-md w-full shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">Upload Knowledge Base File</h3>
              <button onClick={() => setShowUploadModal(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-4 h-4" />
              </button>
            </div>

            {formError && (
              <p className="p-2.5 rounded-xl bg-red-50 text-red-700 text-xs">{formError}</p>
            )}

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Title (Optional)</label>
                <input
                  type="text"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="Defaults to file name"
                  className="w-full px-3.5 py-2 rounded-full text-xs border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Select File (.txt, .md, .pdf)</label>
                <input
                  type="file"
                  accept=".txt,.md,.pdf"
                  onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
                  className="w-full text-xs text-slate-500 file:mr-4 file:py-2 file:px-4 file:rounded-full file:border-0 file:text-xs file:font-semibold file:bg-emerald-50 file:text-emerald-700 hover:file:bg-emerald-100"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                onClick={() => setShowUploadModal(false)}
                className="px-4 py-2 rounded-full text-xs font-semibold text-slate-600 hover:bg-slate-100"
              >
                Cancel
              </button>
              <button
                disabled={!selectedFile || uploadDocMutation.isPending}
                onClick={() => uploadDocMutation.mutate()}
                className="px-5 py-2 rounded-full text-xs font-bold bg-slate-900 text-white hover:bg-slate-800 disabled:opacity-50"
              >
                {uploadDocMutation.isPending ? 'Processing...' : 'Upload & Index'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: NEW ARTICLE (MANUAL) */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-[28px] p-6 max-w-lg w-full shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">New Knowledge Base Article</h3>
              <button onClick={() => setShowCreateModal(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-4 h-4" />
              </button>
            </div>

            {formError && (
              <p className="p-2.5 rounded-xl bg-red-50 text-red-700 text-xs">{formError}</p>
            )}

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Article Title</label>
                <input
                  type="text"
                  required
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="e.g. Workspace Roles & Permissions"
                  className="w-full px-3.5 py-2 rounded-full text-xs border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Content (Markdown supported)</label>
                <textarea
                  rows={6}
                  required
                  value={newContent}
                  onChange={(e) => setNewContent(e.target.value)}
                  placeholder="## Roles Overview&#10;&#10;Explain policies, instructions, and limits..."
                  className="w-full p-3 rounded-2xl text-xs border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                onClick={() => setShowCreateModal(false)}
                className="px-4 py-2 rounded-full text-xs font-semibold text-slate-600 hover:bg-slate-100"
              >
                Cancel
              </button>
              <button
                disabled={!newTitle.trim() || !newContent.trim() || uploadDocMutation.isPending}
                onClick={() => uploadDocMutation.mutate()}
                className="px-5 py-2 rounded-full text-xs font-bold bg-slate-900 text-white hover:bg-slate-800 disabled:opacity-50"
              >
                {uploadDocMutation.isPending ? 'Saving...' : 'Save & Index'}
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};
