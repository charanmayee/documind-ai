import { useState, useEffect, useRef } from 'react';
import { jsPDF } from 'jspdf';
import { Document, Page, pdfjs } from 'react-pdf';
import 'react-pdf/dist/Page/AnnotationLayer.css';
import 'react-pdf/dist/Page/TextLayer.css';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import './App.css';

const API_URL = import.meta.env.VITE_API_URL;

pdfjs.GlobalWorkerOptions.workerSrc = new URL(
  'pdfjs-dist/build/pdf.worker.min.mjs',
  import.meta.url
).toString();

function App() {
  const [selectedFile, setSelectedFile] = useState(null);
  const [error, setError] = useState('');
  const [uploadStatus, setUploadStatus] = useState('');
  const [uploadedDocument, setUploadedDocument] = useState(null);
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState('');
  const [messages, setMessages] = useState([]);
  const [showDocuments, setShowDocuments] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [openedFromDocuments, setOpenedFromDocuments] = useState(false);

  const [theme, setTheme] = useState(() => {
    return localStorage.getItem('documind_theme') || 'dark';
  });

  const [previewFileId, setPreviewFileId] = useState(null);
  const [previewZoom, setPreviewZoom] = useState("page-width");
  const [isFullscreenPreview, setIsFullscreenPreview] = useState(false);
  const [previewNumPages, setPreviewNumPages] = useState(null);
  const [previewPageNumber, setPreviewPageNumber] = useState(1);
  const [previewContainerWidth, setPreviewContainerWidth] = useState(800);
  const previewContainerRef = useRef(null);
  const previewPageRefs = useRef([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [recentChatSearch, setRecentChatSearch] = useState('');
  const [sortOption, setSortOption] = useState('newest');
  const isOpeningConversation = useRef(false);
  const [conversations, setConversations] = useState(() => {
    try {
      return JSON.parse(
        localStorage.getItem('documind_conversations')
      ) || [];
    } catch {
      return [];
    }
  });

  const [activeConversationId, setActiveConversationId] = useState(
    () => Date.now().toString()
  );
  const [asking, setAsking] = useState(false);

  useEffect(() => {
    const container = previewContainerRef.current;

    if (!container) return;

    const observer = new ResizeObserver(entries => {
      const width = entries[0].contentRect.width;

      if (width > 0) {
        setPreviewContainerWidth(width);
      }
    });

    observer.observe(container);

    return () => observer.disconnect();
  }, [previewFileId]);

  const totalDocuments = conversations.filter(
    chat => chat.document
  ).length;

  const totalPages = conversations.reduce(
    (total, chat) =>
      total + (chat.document?.total_pages || 0),
    0
  );

  const totalConversations = conversations.length;

  const filteredDocuments = conversations
    .filter(chat =>
      chat.document &&
      chat.document.filename
        .toLowerCase()
        .includes(searchTerm.toLowerCase())
    )
    .sort((a, b) => {
      if (sortOption === 'az') {
        return a.document.filename.localeCompare(
          b.document.filename
        );
      }

      const dateA = new Date(a.updatedAt || 0).getTime();
      const dateB = new Date(b.updatedAt || 0).getTime();

      if (sortOption === 'oldest') {
        return dateA - dateB;
      }

      return dateB - dateA;
    });

  // Save conversations in browser storage
  useEffect(() => {
    localStorage.setItem(
      'documind_conversations',
      JSON.stringify(conversations)
    );
  }, [conversations]);

  // Save selected theme
  useEffect(() => {
    localStorage.setItem('documind_theme', theme);
  }, [theme]);

  // Save chat messages without overwriting their document
  useEffect(() => {

    // Do not save messages while switching conversations
    if (isOpeningConversation.current) {
      isOpeningConversation.current = false;
      return;
    }

    if (messages.length === 0) return;

    setConversations(prev => {

      const existing = prev.find(
        chat => chat.id === activeConversationId
      );

      const firstQuestion = messages.find(
        message => message.role === 'user'
      );

      const updatedConversation = {
        id: activeConversationId,
        title: firstQuestion
          ? firstQuestion.content.slice(0, 35)
          : 'New Conversation',
        messages: messages,
        document: existing?.document || null,
        uploadedAt: existing?.uploadedAt || null,
        updatedAt: new Date().toISOString()
      };

      return [
        updatedConversation,
        ...prev.filter(chat => chat.id !== activeConversationId)
      ];
    });

  }, [messages, activeConversationId]);

  const handleFileChange = async (event) => {
    const file = event.target.files[0];

    if (!file) return;

    if (!file.name.toLowerCase().endsWith('.pdf')) {
      setError('Please select a PDF file.');
      setSelectedFile(null);
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      setError('File size must be less than 10 MB.');
      setSelectedFile(null);
      return;
    }

    setError('');
    setSelectedFile(file);
    setUploadedDocument(null);
    setUploadStatus('Uploading PDF...');

    try {
      const formData = new FormData();
      formData.append('file', file);

      const response = await fetch(`${API_URL}/upload-pdf`, {
        method: 'POST',
        body: formData
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || 'PDF upload failed.');
      }

      setUploadedDocument(data);

      // Save this PDF only to the active conversation
      setConversations(prev => {
        const existing = prev.find(
          chat => chat.id === activeConversationId
        );

        const updatedConversation = {
          id: activeConversationId,
          title: existing?.title || 'New Conversation',
          messages: existing?.messages || [],
          document: data,
          uploadedAt: new Date().toISOString(),
          updatedAt: new Date().toISOString()
        };

        return [
          updatedConversation,
          ...prev.filter(chat => chat.id !== activeConversationId)
        ];
      });

      setUploadStatus('PDF uploaded and processed successfully!');
    } catch (err) {
      setUploadStatus('');
      setError(err.message || 'Unable to connect to the backend.');
    }
  };

  const handleAskQuestion = async (questionText = question) => {
    if (!uploadedDocument) {
      setError('Please upload a PDF first.');
      return;
    }

    if (!questionText.trim()) {
      setError('Please enter a question.');
      return;
    }

    setError('');
    setAsking(true);

    const currentQuestion = questionText.trim();

    setMessages(prev => [
      ...prev,
      { role: 'user', content: currentQuestion }
    ]);

    try {
      const context = uploadedDocument.pages
        .map(page => page.content)
        .join('\n\n');

      const requestStart = performance.now();
      const response = await fetch(
        `${API_URL}/ask-question`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            context: context,
            question: currentQuestion
          })
        }
      );

      const data = await response.json();
      const requestEnd = performance.now();

      console.log(
        "Frontend request time:",
        ((requestEnd - requestStart) / 1000).toFixed(2),
        "seconds"
      );

      if (!response.ok) {
        throw new Error(data.detail || 'Unable to get an answer.');
      }

      setMessages(prev => [
        ...prev,
        { role: 'assistant', content: data.answer }
      ]);

      setQuestion('');
    } catch (err) {
      setError(err.message || 'Something went wrong.');
    } finally {
      setAsking(false);
    }
  };

  const handleDownloadPreview = async () => {
    try {
      const chat = conversations.find(
        chat => chat.document?.file_id === previewFileId
      );

      const filename =
        chat?.document?.filename || 'Document.pdf';

      const response = await fetch(
        `${API_URL}/preview-pdf/${previewFileId}?filename=${encodeURIComponent(filename)}`
      );

      if (!response.ok) {
        throw new Error('Unable to download PDF.');
      }

      const blob = await response.blob();
      const blobUrl = URL.createObjectURL(blob);

      const link = document.createElement('a');
      link.href = blobUrl;
      link.download = filename;

      document.body.appendChild(link);
      link.click();
      link.remove();

      URL.revokeObjectURL(blobUrl);

    } catch (err) {
      setError(err.message);
    }
  };

  const handleZoomIn = () => {
    setPreviewZoom(prev => {
      const current = prev === 'page-width' ? 100 : Number(prev);
      return Math.min(current + 20, 200);
    });
  };

  const handleZoomOut = () => {
    setPreviewZoom(prev => {
      const current = prev === 'page-width' ? 100 : Number(prev);
      return Math.max(current - 20, 40);
    });
  };

  const handleFitWidth = () => {
    setPreviewZoom('page-width');
  };

  const handlePreviousPage = () => {
    setPreviewPageNumber(prev => {
      const nextPage = Math.max(prev - 1, 1);
      previewPageRefs.current[nextPage - 1]?.scrollIntoView({
        behavior: 'smooth',
        block: 'start'
      });
      return nextPage;
    });
  };

  const handleNextPage = () => {
    setPreviewPageNumber(prev => {
      const nextPage = Math.min(prev + 1, previewNumPages || 1);
      previewPageRefs.current[nextPage - 1]?.scrollIntoView({
        behavior: 'smooth',
        block: 'start'
      });
      return nextPage;
    });
  };

  const onPreviewLoadSuccess = ({ numPages }) => {
    setPreviewNumPages(numPages);
    setPreviewPageNumber(1);
    previewPageRefs.current = [];
  };

  const handleDownloadChat = () => {
    if (messages.length === 0) {
      setError('There are no messages to download.');
      return;
    }

    const doc = new jsPDF();

    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();

    const margin = 20;
    const maxWidth = pageWidth - margin * 2;

    let y = 20;

    // Document title
    doc.setFontSize(20);
    doc.setFont('helvetica', 'bold');
    doc.text('DocuMind AI - Chat History', margin, y);

    y += 12;

    // PDF filename
    doc.setFontSize(10);
    doc.setFont('helvetica', 'normal');

    doc.text(
      `Document: ${uploadedDocument?.filename || 'Not available'}`,
      margin,
      y
    );

    y += 12;

    // Conversation messages
    messages.forEach((message) => {
      const isUser = message.role === 'user';

      doc.setFontSize(12);
      doc.setFont('helvetica', 'bold');

      const heading = isUser ? 'You:' : 'Gemini AI:';

      const headingLines = doc.splitTextToSize(heading, maxWidth);

      if (y + headingLines.length * 6 > pageHeight - margin) {
        doc.addPage();
        y = 20;
      }

      doc.text(headingLines, margin, y);
      y += headingLines.length * 6 + 2;

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(10);

      const content = message.content.replace(/[#*_`]/g, '');

      const lines = doc.splitTextToSize(content, maxWidth);

      lines.forEach((line) => {
        if (y > pageHeight - margin) {
          doc.addPage();
          y = 20;
        }

        doc.text(line, margin, y);
        y += 6;
      });

      y += 8;
    });

    // Download the PDF
    doc.save('DocuMind_AI_Chat_History.pdf');
  };

  const handleNewConversation = () => {
    setMobileSidebarOpen(false);
    setShowDocuments(false);
    setShowSettings(false);

    const newId = Date.now().toString();

    setMessages([]);
    setQuestion('');
    setAnswer('');
    setError('');
    setSelectedFile(null);
    setUploadedDocument(null);
    setUploadStatus('');

    setActiveConversationId(newId);

    // Create a completely fresh conversation without an old PDF
    setConversations(prev => [
      {
        id: newId,
        title: 'New Conversation',
        messages: [],
        document: null,
        uploadedAt: null,
        updatedAt: new Date().toISOString()
      },
      ...prev
    ]);
  };

  const handleClearConversation = () => {
    if (!activeConversationId) return;

    const confirmed = window.confirm(
      'Are you sure you want to clear this conversation?'
    );

    if (!confirmed) return;

    setMessages([]);

    setConversations(prev =>
      prev.map(chat =>
        chat.id === activeConversationId
          ? { ...chat, messages: [] }
          : chat
      )
    );

    setAnswer('');
    setQuestion('');
  };

  // Open an older conversation
  const handleOpenConversation = (chat) => {
    setMobileSidebarOpen(false);
    setShowDocuments(false);
    setShowSettings(false);

    // Prevent automatic saving during conversation switching
    isOpeningConversation.current = true;

    // Restore the selected conversation
    setActiveConversationId(chat.id);

    // Restore its own messages
    setMessages(chat.messages || []);

    // Restore its own PDF
    setUploadedDocument(chat.document || null);

    setSelectedFile(null);
    setQuestion('');
    setAnswer('');
    setError('');
    setUploadStatus('');
  };

  const handleDeleteConversation = async (chatId) => {
    const confirmed = window.confirm(
      'Are you sure you want to delete this conversation and its associated PDF? This action cannot be undone.'
    );

    if (!confirmed) return;

    try {
      const chatToDelete = conversations.find(
        chat => chat.id === chatId
      );

      const fileId = chatToDelete?.document?.file_id;

      // Check whether another conversation uses this PDF
      const isUsedElsewhere = conversations.some(
        chat =>
          chat.id !== chatId &&
          chat.document?.file_id === fileId
      );

      // Delete the backend PDF only if no other conversation uses it
      if (fileId && !isUsedElsewhere) {
        const response = await fetch(
          `${API_URL}/delete-pdf/${fileId}`,
          {
            method: 'DELETE'
          }
        );

        const data = await response.json();

        if (!response.ok) {
          throw new Error(
            data.detail || 'Unable to delete PDF.'
          );
        }
      }

      setConversations(prev =>
        prev.filter(chat => chat.id !== chatId)
      );

      if (activeConversationId === chatId) {
        setMessages([]);
        setUploadedDocument(null);
        setSelectedFile(null);
        setQuestion('');
        setAnswer('');
        setError('');
        setActiveConversationId(Date.now().toString());
      }
    } catch (err) {
      setError(err.message || 'Unable to delete conversation.');
    }
  };

  return (
    <div className={`app-container ${theme}-theme`}>

      {/* Sidebar */}
      <aside className={`sidebar ${mobileSidebarOpen ? 'mobile-open' : ''}`}>
        <div className="logo">
          <span className="logo-icon">✦</span>
          <h2>DocuMind <span>AI</span></h2>
        </div>

        <button
          className="new-chat"
          onClick={handleNewConversation}
        >
          + New Conversation
        </button>

        <div className="sidebar-section">
          <p className="section-title">WORKSPACE</p>
          <div
            className={`sidebar-item ${
              !showDocuments && !showSettings ? 'active' : ''
            }`}
            onClick={() => {
              setShowDocuments(false);
              setShowSettings(false);
              setMobileSidebarOpen(false);
            }}
          >
            💬 Chat with PDF
          </div>
          <div
            className={`sidebar-item ${showDocuments && !showSettings ? 'active' : ''}`}
            onClick={() => {
              setShowDocuments(true);
              setShowSettings(false);
              setMobileSidebarOpen(false);
            }}
          >
            📁 My Documents
          </div>
          <div className="sidebar-item recent-chats-heading">
            <span>🕘 Recent Chats</span>
            <span className="chat-count">{conversations.length}</span>
          </div>

          <input
            type="text"
            className="recent-chat-search"
            placeholder="🔍 Search chats..."
            value={recentChatSearch}
            onChange={(e) => setRecentChatSearch(e.target.value)}
          />

          <div className="recent-chats-list">
            {conversations.length === 0 ? (
              <p className="no-chats">No conversations yet</p>
            ) : (
              conversations
                .filter(chat =>
                  (chat.title || 'New Conversation')
                    .toLowerCase()
                    .includes(recentChatSearch.toLowerCase())
                )
                .map((chat) => (
                <div className="recent-chat-row" key={chat.id}>
                  <button
                    className={`recent-chat ${
                      activeConversationId === chat.id ? 'active' : ''
                    }`}
                    onClick={() => handleOpenConversation(chat)}
                    title={chat.title}
                  >
                    💬 {chat.title}
                  </button>

                  <button
                    className="delete-chat"
                    onClick={() => handleDeleteConversation(chat.id)}
                    title="Delete conversation"
                  >
                    🗑️
                  </button>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="sidebar-bottom">
          <div
            className={`sidebar-item ${showSettings ? 'active' : ''}`}
            onClick={() => {
              setShowSettings(true);
              setShowDocuments(false);
              setMobileSidebarOpen(false);
            }}
          >
            ⚙ Settings
          </div>
          <div className="profile">
            <div className="avatar">U</div>
            <div>
              <strong>My Workspace</strong>
              <small>Free Account</small>
            </div>
          </div>
        </div>
      </aside>

      {mobileSidebarOpen && (
        <button
          className="mobile-sidebar-backdrop"
          aria-label="Close navigation menu"
          onClick={() => setMobileSidebarOpen(false)}
        />
      )}

      {/* Main Content */}
      <main className="main-content">

        {showSettings ? (
          <section className="settings-page">
            <button
              className="back-to-documents"
              onClick={() => {
                setShowSettings(false);
                setShowDocuments(false);
                setOpenedFromDocuments(false);
              }}
            >
              ← Back to Chat
            </button>

            <button
              className="mobile-menu-button"
              onClick={() => setMobileSidebarOpen(true)}
              aria-label="Open navigation menu"
            >
              ☰
            </button>

            <h2>⚙ Settings</h2>
            <p>Customize your DocuMind AI experience.</p>

            <div className="settings-card">
              <h3>🎨 Appearance</h3>
              <p>Choose your preferred application theme.</p>

              <div className="settings-options">
                <button
                  className={theme === 'dark' ? 'selected-setting' : ''}
                  onClick={() => setTheme('dark')}
                >
                  🌙 Dark Mode
                </button>

                <button
                  className={theme === 'light' ? 'selected-setting' : ''}
                  onClick={() => setTheme('light')}
                >
                  ☀️ Light Mode
                </button>
              </div>
            </div>

            <div className="settings-card">
              <h3>🤖 AI Assistant</h3>
              <p>AI Provider: Google Gemini</p>
              <p>Application: DocuMind AI</p>
              <p>Purpose: AI-powered PDF Question Answering</p>
            </div>

            <div className="settings-card">
              <h3>ℹ️ About DocuMind AI</h3>
              <p>
                DocuMind AI helps users upload PDF documents,
                ask questions, and receive intelligent answers
                based on their document content.
              </p>
              <p>Frontend: React</p>
              <p>Backend: FastAPI</p>
              <p>AI Model: Gemini</p>
              <p>Version: 1.0.0</p>
            </div>
          </section>
        ) : showDocuments ? (
          <section className="documents-page">
            <button
              className="mobile-menu-button"
              onClick={() => setMobileSidebarOpen(true)}
              aria-label="Open navigation menu"
            >
              ☰
            </button>

            <h2>📁 My Documents</h2>
            <p>All your uploaded PDF documents</p>
            <div className="document-stats">
              <div className="stat-card">
                <span>📄</span>
                <div>
                  <h3>{totalDocuments}</h3>
                  <p>Total PDFs</p>
                </div>
              </div>

              <div className="stat-card">
                <span>📚</span>
                <div>
                  <h3>{totalPages}</h3>
                  <p>Total Pages</p>
                </div>
              </div>

              <div className="stat-card">
                <span>💬</span>
                <div>
                  <h3>{totalConversations}</h3>
                  <p>Conversations</p>
                </div>
              </div>
            </div>
            <input
              type="text"
              className="document-search"
              placeholder="🔍 Search documents by filename..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
            <select
              className="document-sort"
              value={sortOption}
              onChange={(e) => setSortOption(e.target.value)}
            >
              <option value="newest">Newest First</option>
              <option value="oldest">Oldest First</option>
              <option value="az">Name (A–Z)</option>
            </select>

            <div className="documents-grid">
              {filteredDocuments.length === 0 ? (
                <p>
                  {conversations.some(chat => chat.document)
                    ? 'No matching documents found.'
                    : 'No documents uploaded yet.'}
                </p>
              ) : (
                filteredDocuments.map(chat => (
                    <div className="document-card" key={chat.id}>
                      <div className="document-card-icon">📄</div>
                      <h3>{chat.document.filename}</h3>
                      <p>
                        PDF Document · {chat.document.total_pages} Pages
                      </p>
                      <p>
                        Uploaded: {
                          chat.uploadedAt
                            ? new Date(chat.uploadedAt).toLocaleDateString()
                            : 'Date unavailable'
                        }
                      </p>
                      <p>
                        Last activity: {
                          chat.updatedAt
                            ? new Date(chat.updatedAt).toLocaleDateString()
                            : 'Date unavailable'
                        }
                      </p>
                      <button
                        onClick={() => {
                          setOpenedFromDocuments(true);
                          handleOpenConversation(chat);
                        }}
                      >
                        Open Chat
                      </button>
                      <button
                        disabled={!chat.document.file_id}
                        onClick={() => {
                          setPreviewPageNumber(1);
                          setPreviewNumPages(null);
                          setPreviewZoom('page-width');
                          setPreviewFileId(chat.document.file_id);
                        }}
                      >
                        👁 Preview PDF
                      </button>
                      <button
                        className="delete-document-button"
                        onClick={() => handleDeleteConversation(chat.id)}
                      >
                        🗑️ Delete
                      </button>
                    </div>
                ))
              )}
            </div>

            {previewFileId && (
              <div
                className={`pdf-preview-modal ${
                  isFullscreenPreview ? "fullscreen-preview" : ""
                }`}
              >
                <div
                  className={`pdf-preview-content ${
                    isFullscreenPreview ? "fullscreen-preview-content" : ""
                  }`}
                >
                  <div className="pdf-preview-header">

                    <button
                      className="back-to-documents"
                      onClick={() => setPreviewFileId(null)}
                    >
                      ← Back to My Documents
                    </button>

                    <h3>PDF Preview</h3>
                    <div className="pdf-toolbar">

                      <button
                        className="pdf-toolbar-btn pdf-zoom-btn"
                        onClick={handleZoomOut}
                        title="Zoom Out"
                        aria-label="Zoom Out"
                      >
                        −
                      </button>

                      <button
                        className="pdf-toolbar-btn pdf-zoom-btn"
                        onClick={handleZoomIn}
                        title="Zoom In"
                        aria-label="Zoom In"
                      >
                        +
                      </button>

                      <button
                        className="pdf-toolbar-btn"
                        onClick={handleFitWidth}
                      >
                        Fit Width
                      </button>

                      <button
                        className="pdf-toolbar-btn"
                        onClick={handlePreviousPage}
                        disabled={previewPageNumber <= 1}
                      >
                        ← Prev
                      </button>

                      <span className="pdf-page-count">
                        {previewPageNumber}/{previewNumPages || 0}
                      </span>

                      <button
                        className="pdf-toolbar-btn"
                        onClick={handleNextPage}
                        disabled={previewPageNumber >= previewNumPages}
                      >
                        Next →
                      </button>

                      <button
                        className="pdf-toolbar-btn"
                        onClick={() => setIsFullscreenPreview(prev => !prev)}
                      >
                        {isFullscreenPreview ? '⛶ Exit Full Screen' : '⛶ Full Screen'}
                      </button>

                      <button
                        className="pdf-toolbar-btn"
                        onClick={handleDownloadPreview}
                      >
                        ↓ Download
                      </button>

                      <button
                        className="pdf-toolbar-btn"
                        onClick={() => setPreviewFileId(null)}
                      >
                        ✕ Close
                      </button>

                    </div>
                  </div>

                  <div
                    ref={previewContainerRef}
                    className="pdf-render-container"
                    style={{
                      width: '100%',
                      flex: '1 1 0',
                      minHeight: 0,
                      height: 'auto',
                      overflow: 'auto',
                      display: 'flex',
                      justifyContent: 'center',
                      alignItems: 'flex-start'
                    }}
                  >
                    <Document
                      file={`${API_URL}/preview-pdf/${previewFileId}?filename=${encodeURIComponent(
                        conversations.find(
                          chat => chat.document?.file_id === previewFileId
                        )?.document?.filename || 'Document.pdf'
                      )}`}
                      onLoadSuccess={onPreviewLoadSuccess}
                      onLoadError={(error) => setError(error.message)}
                      loading="Loading PDF..."
                    >
                      {Array.from(
                        new Array(previewNumPages || 0),
                        (_, index) => (
                          <div
                            className="pdf-page-wrapper"
                            key={`pdf-page-${index + 1}`}
                            ref={(element) => {
                              previewPageRefs.current[index] = element;
                            }}
                          >
                            <Page
                              pageNumber={index + 1}
                              width={Math.max(
                                260,
                                (previewContainerWidth - 16) *
                                  (previewZoom === 'page-width'
                                    ? 1
                                    : Number(previewZoom) / 100)
                              )}
                            />
                          </div>
                        )
                      )}
                    </Document>
                  </div>
                </div>
              </div>
            )}
          </section>
        ) : (
        <>
        <header className="topbar">
          {openedFromDocuments && (
            <button
              className="back-to-documents"
              onClick={() => {
                setShowDocuments(true);
                setShowSettings(false);
                setOpenedFromDocuments(false);
              }}
            >
              ← Back to My Documents
            </button>
          )}

          <button
            className="mobile-menu-button"
            onClick={() => setMobileSidebarOpen(true)}
            aria-label="Open navigation menu"
          >
            ☰
          </button>

          <div>
            <h3>AI Document Assistant</h3>
            <p>Upload a PDF and start asking questions</p>
          </div>

          <span className="status">● AI Ready</span>
        </header>

        <section className={`welcome-section ${uploadedDocument ? 'chat-mode' : ''}`}>
          {!uploadedDocument && (
            <>
              <div className="welcome-icon">✦</div>

              <h1>
                Chat with your <span>Documents.</span>
              </h1>

              <p>
                Your personal AI assistant. Upload documents,
                ask questions and get intelligent answers instantly.
              </p>
            </>
          )}

          {!uploadedDocument && (
            <div className="upload-box">
              <div className="upload-icon">📄</div>

              <h3>Upload your PDF document</h3>

              <p>Choose a PDF from your computer to get started</p>

              <input
                type="file"
                id="pdf-upload"
                accept=".pdf,application/pdf"
                hidden
                disabled={uploadStatus === 'Uploading PDF...'}
                onChange={handleFileChange}
              />

              <label
                htmlFor="pdf-upload"
                className={`upload-button ${
                  uploadStatus === 'Uploading PDF...' ? 'uploading' : ''
                }`}
              >
                {uploadStatus === 'Uploading PDF...' ? 'Uploading...' : 'Choose PDF'}
              </label>

              {uploadStatus === 'Uploading PDF...' && (
                <div className="upload-loading-status">
                  <div className="upload-spinner"></div>
                  <p>Please wait, processing your PDF...</p>
                </div>
              )}

              {uploadStatus === 'PDF uploaded and processed successfully!' && (
                <div className="upload-success-message">
                  <span>✓</span>
                  <div>
                    <strong>Upload Successful!</strong>
                    <p>Your PDF is ready. You can start asking questions.</p>
                  </div>
                </div>
              )}

              {error && (
                <div className="upload-error-message">
                  <span>⚠</span>
                  <p>{error}</p>
                </div>
              )}

              <small>PDF files only • Maximum 10 MB</small>
            </div>
          )}

          {(uploadedDocument || messages.length > 0) && (
            <div className="chat-section">
              <h3>💬 Chat with your PDF</h3>

              {messages.length > 0 && (
                <button
                  className="download-chat-button"
                  onClick={handleDownloadChat}
                >
                  📥 Download Chat as PDF
                </button>
              )}
              <button
                onClick={handleClearConversation}
                disabled={!messages.length}
              >
                🗑️ Clear Chat
              </button>

              {uploadedDocument && (
                <div className="document-info">
                  <span className="document-info-icon">📄</span>

                  <div className="document-info-text">
                    <strong>{uploadedDocument.filename}</strong>
                    <small>
                      PDF Document · {uploadedDocument.total_pages} Pages
                    </small>
                  </div>

                  <input
                    type="file"
                    id="pdf-replace"
                    accept=".pdf,application/pdf"
                    hidden
                    onChange={handleFileChange}
                  />

                  <label
                    htmlFor="pdf-replace"
                    className="change-pdf-button"
                  >
                    Change PDF
                  </label>

                  <span className="document-ready">● Ready</span>
                </div>
              )}

              <p>
                Your document is ready! Ask any question about its content.
              </p>

              <div className="chat-messages">
                {messages.map((message, index) => (
                  <div
                    key={index}
                    className={
                      message.role === 'user'
                        ? 'user-message'
                        : 'answer-box'
                    }
                  >
                    <h4>
                      {message.role === 'user'
                        ? 'You'
                        : '✨ Gemini AI'}
                    </h4>

                    {message.role === 'user' ? (
                      <p>{message.content}</p>
                    ) : (
                      <div className="message-content">
                        <ReactMarkdown remarkPlugins={[remarkGfm]}>
                          {message.content
                            .replace(/\\\*/g, '*')
                            .replace(/&#x20;/g, ' ')}
                        </ReactMarkdown>

                        {message.role === 'assistant' && (
                          <button
                            className="copy-response-btn"
                            onClick={() =>
                              navigator.clipboard.writeText(message.content)
                            }
                          >
                            📋 Copy Response
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                ))}

                {asking && (
                  <div className="answer-box typing-box">
                    <h4>✨ Gemini AI</h4>
                    <div className="ai-thinking">
                      <div className="typing-indicator">
                        <span></span>
                        <span></span>
                        <span></span>
                      </div>
                      

                      <div className="thinking-text">
                        <strong>Gemini is thinking</strong>
                        <small>Analyzing your document and preparing an answer...</small>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              <form
                className="chat-composer"
                onSubmit={(event) => {
                  event.preventDefault();
                  if (!asking) handleAskQuestion();
                }}
              >
                <textarea
                  placeholder="Ask something about your document..."
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();

                      if (!asking && question.trim()) {
                        handleAskQuestion();
                      }
                    }
                  }}
                  rows={2}
                />

                <button
                  type="submit"
                  disabled={asking || !question.trim()}
                  className="upload-button"
                >
                  {asking ? 'Thinking...' : 'Ask Gemini'}
                </button>
              </form>

              {error && (
                <p style={{ color: '#f87171' }}>{error}</p>
              )}
            </div>
          )}

        </section>

        <footer>
          Powered by Gemini AI • DocuMind AI
        </footer>

        </>
        )}
      </main>
    </div>
  );
}

export default App;
