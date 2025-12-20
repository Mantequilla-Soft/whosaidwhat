// Global state
let currentUser1 = '';
let currentUser2 = '';
let currentPage = 1;
let allMessages = [];
let hasMoreMessages = false;
let currentAbortController = null; // For cancelling in-flight requests
let currentTab = 'conversation'; // Track current tab
let currentSearchType = 'conversation'; // Track what type of search we're doing

// Cancel any ongoing request
function cancelCurrentRequest() {
  if (currentAbortController) {
    currentAbortController.abort();
    currentAbortController = null;
  }
}

// Switch between tabs
function switchTab(tab) {
  currentTab = tab;
  
  // Update tab buttons
  document.querySelectorAll('.tab-btn').forEach(btn => btn.classList.remove('active'));
  event.target.classList.add('active');
  
  // Show/hide panels
  document.getElementById('conversation-panel').classList.toggle('hidden', tab !== 'conversation');
  document.getElementById('who-told-me-panel').classList.toggle('hidden', tab !== 'who-told-me');
  
  // Hide results when switching tabs
  hideResults();
  hideError();
}

// Search for conversation between two users
async function searchConversation() {
  const user1 = document.getElementById('user1').value.trim().toLowerCase();
  const user2 = document.getElementById('user2').value.trim().toLowerCase();
  const startDate = document.getElementById('startDate').value;
  const endDate = document.getElementById('endDate').value;
  const limit = document.getElementById('limit').value;

  if (!user1 || !user2) {
    showError('Please enter both usernames');
    return;
  }

  // Cancel any previous request
  cancelCurrentRequest();
  
  // Create new abort controller for this request
  currentAbortController = new AbortController();

  // Store current users for message display
  currentUser1 = user1;
  currentUser2 = user2;
  currentPage = 1;
  allMessages = [];

  showLoading(true);
  hideError();
  hideResults();

  try {
    const params = new URLSearchParams({
      user1,
      user2,
      limit
    });

    if (startDate) params.append('startDate', startDate);
    if (endDate) params.append('endDate', endDate);

    params.append('page', '1');

    const response = await fetch(`/api/conversation?${params}`, {
      signal: currentAbortController.signal
    });
    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || 'Failed to fetch conversation');
    }

    allMessages = data.comments;
    hasMoreMessages = data.hasMore;
    currentSearchType = 'conversation';
    displayResults(data.comments, user1, user2, data.hasMore, data.totalFetched);
  } catch (error) {
    // Don't show error for aborted requests (user started new search)
    if (error.name === 'AbortError') {
      console.log('Request cancelled');
      return;
    }
    showError(error.message);
  } finally {
    showLoading(false);
  }
}

// Search for "Who told me?" - replies containing keywords
async function searchWhoToldMe() {
  const username = document.getElementById('wtm-username').value.trim().toLowerCase();
  const keyword = document.getElementById('wtm-keyword').value.trim();
  const startDate = document.getElementById('wtm-startDate').value;
  const endDate = document.getElementById('wtm-endDate').value;
  const limit = document.getElementById('wtm-limit').value;

  if (!username) {
    showError('Please enter your username');
    return;
  }

  if (!keyword) {
    showError('Please enter keywords or a phrase to search for');
    return;
  }

  // Cancel any previous request
  cancelCurrentRequest();
  
  // Create new abort controller for this request
  currentAbortController = new AbortController();

  currentUser1 = username;
  currentPage = 1;
  allMessages = [];

  showLoading(true);
  hideError();
  hideResults();

  try {
    const params = new URLSearchParams({
      username,
      keyword,
      limit
    });

    if (startDate) params.append('startDate', startDate);
    if (endDate) params.append('endDate', endDate);

    params.append('page', '1');

    const response = await fetch(`/api/who-told-me?${params}`, {
      signal: currentAbortController.signal
    });
    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || 'Failed to search replies');
    }

    allMessages = data.comments;
    hasMoreMessages = data.hasMore;
    currentSearchType = 'who-told-me';
    displayWhoToldMeResults(data.comments, username, keyword, data.hasMore, data.totalFetched);
  } catch (error) {
    if (error.name === 'AbortError') {
      console.log('Request cancelled');
      return;
    }
    showError(error.message);
  } finally {
    showLoading(false);
  }
}

// Display "Who told me?" results
function displayWhoToldMeResults(comments, username, keyword, hasMore = false, totalFetched = 0) {
  const results = document.getElementById('results');
  const userNames = document.getElementById('userNames');
  const messageCount = document.getElementById('messageCount');
  const chatContainer = document.getElementById('chatContainer');
  const paginationControls = document.getElementById('paginationControls');

  userNames.innerHTML = `replies to <span style="color: #e31337;">@${username}</span> containing "<span style="color: #4CAF50;">${escapeHtml(keyword)}</span>"`;
  messageCount.textContent = `Found ${allMessages.length} matching replies`;

  chatContainer.innerHTML = '';

  if (comments.length === 0 && allMessages.length === 0) {
    chatContainer.innerHTML = `
      <div style="text-align: center; padding: 40px; color: #888;">
        <p>No replies found containing "${escapeHtml(keyword)}"</p>
        <p style="margin-top: 10px; font-size: 0.9rem;">
          Try different keywords or adjust the date range.
        </p>
      </div>
    `;
    paginationControls.classList.add('hidden');
  } else {
    allMessages.forEach((comment, index) => {
      const messageEl = createWhoToldMeElement(comment, keyword, index);
      chatContainer.appendChild(messageEl);
    });

    if (hasMore) {
      paginationControls.classList.remove('hidden');
    } else {
      paginationControls.classList.add('hidden');
    }
  }

  results.classList.remove('hidden');
}

// Create a "Who told me?" result element
function createWhoToldMeElement(comment, keyword, index) {
  const messageDiv = document.createElement('div');
  messageDiv.className = 'message who-told-me-result';
  messageDiv.style.animationDelay = `${index * 0.05}s`;

  const date = new Date(comment.created);
  const formattedDate = formatDate(date);
  const formattedTime = formatTime(date);

  // Process and highlight the keyword in the body
  const processedBody = highlightKeyword(processMarkdown(comment.body), keyword);

  messageDiv.innerHTML = `
    <div class="message-bubble">
      <div class="message-author">
        <strong>@${comment.author}</strong> told you:
      </div>
      <div class="message-body">${processedBody}</div>
    </div>
    <div class="message-meta">
      <span>${formattedDate} at ${formattedTime}</span>
      <a href="${comment.postUrl}" target="_blank" title="View in context">
        📎 View Context
      </a>
      <a href="https://hive.blog/@${comment.author}/${comment.permlink}" target="_blank" title="View this comment">
        💬 View Comment
      </a>
    </div>
  `;

  return messageDiv;
}

// Highlight keyword in text
function highlightKeyword(text, keyword) {
  if (!keyword) return text;
  const regex = new RegExp(`(${escapeRegex(keyword)})`, 'gi');
  return text.replace(regex, '<mark class="highlight">$1</mark>');
}

// Escape regex special characters
function escapeRegex(string) {
  return string.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// Display the conversation results
function displayResults(comments, user1, user2, hasMore = false, totalFetched = 0) {
  const results = document.getElementById('results');
  const userNames = document.getElementById('userNames');
  const messageCount = document.getElementById('messageCount');
  const chatContainer = document.getElementById('chatContainer');
  const paginationControls = document.getElementById('paginationControls');

  userNames.textContent = `@${user1} and @${user2}`;
  messageCount.textContent = `Showing ${allMessages.length} messages${totalFetched > allMessages.length ? ` (${totalFetched} total found)` : ''}`;

  chatContainer.innerHTML = '';

  if (comments.length === 0 && allMessages.length === 0) {
    chatContainer.innerHTML = `
      <div style="text-align: center; padding: 40px; color: #888;">
        <p>No conversation found between these users.</p>
        <p style="margin-top: 10px; font-size: 0.9rem;">
          Try adjusting the date range or increasing the message limit.
        </p>
      </div>
    `;
    paginationControls.classList.add('hidden');
  } else {
    allMessages.forEach((comment, index) => {
      const messageEl = createMessageElement(comment, user1, index);
      chatContainer.appendChild(messageEl);
    });

    // Show/hide load more button
    if (hasMore) {
      paginationControls.classList.remove('hidden');
    } else {
      paginationControls.classList.add('hidden');
    }
  }

  results.classList.remove('hidden');
}

// Load more older messages
async function loadMoreMessages() {
  const user1 = document.getElementById('user1').value.trim().toLowerCase();
  const user2 = document.getElementById('user2').value.trim().toLowerCase();
  const startDate = document.getElementById('startDate').value;
  const endDate = document.getElementById('endDate').value;
  const limit = document.getElementById('limit').value;

  currentPage++;
  showLoadingMore(true);

  try {
    const params = new URLSearchParams({
      user1,
      user2,
      limit,
      page: currentPage.toString()
    });

    if (startDate) params.append('startDate', startDate);
    if (endDate) params.append('endDate', endDate);

    const response = await fetch(`/api/conversation?${params}`);
    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || 'Failed to fetch more messages');
    }

    // Append new messages to allMessages
    allMessages = [...allMessages, ...data.comments];
    hasMoreMessages = data.hasMore;

    // Re-render with all messages
    displayResults(data.comments, user1, user2, data.hasMore, data.totalFetched);

    // Scroll to the newly loaded messages
    const chatContainer = document.getElementById('chatContainer');
    chatContainer.scrollTop = chatContainer.scrollHeight;
  } catch (error) {
    showError(error.message);
    currentPage--; // Revert page on error
  } finally {
    showLoadingMore(false);
  }
}

// Show/hide loading more spinner
function showLoadingMore(show) {
  const loadMoreBtn = document.getElementById('loadMoreBtn');
  const loadingMore = document.getElementById('loadingMore');
  
  if (show) {
    loadMoreBtn.classList.add('hidden');
    loadingMore.classList.remove('hidden');
  } else {
    loadMoreBtn.classList.remove('hidden');
    loadingMore.classList.add('hidden');
  }
}

// Create a message element
function createMessageElement(comment, user1, index) {
  const isUser1 = comment.author.toLowerCase() === user1.toLowerCase();
  const messageDiv = document.createElement('div');
  messageDiv.className = `message ${isUser1 ? 'user1' : 'user2'}`;
  messageDiv.style.animationDelay = `${index * 0.05}s`;

  const date = new Date(comment.created);
  const formattedDate = formatDate(date);
  const formattedTime = formatTime(date);

  // Process markdown-style content (basic)
  const processedBody = processMarkdown(comment.body);

  messageDiv.innerHTML = `
    <div class="message-bubble">
      <div class="message-author">@${comment.author}</div>
      <div class="message-body">${processedBody}</div>
    </div>
    <div class="message-meta">
      <span>${formattedDate} at ${formattedTime}</span>
      <a href="${comment.postUrl}" target="_blank" title="View in context">
        📎 Original Post
      </a>
      <a href="https://hive.blog/@${comment.parentAuthor}/${comment.parentPermlink}" target="_blank" title="View parent comment">
        ↩️ Reply to @${comment.parentAuthor}
      </a>
    </div>
  `;

  return messageDiv;
}

// Basic markdown processing
function processMarkdown(text) {
  // Escape HTML first
  let processed = escapeHtml(text);
  
  // Convert markdown images to HTML
  processed = processed.replace(
    /!\[([^\]]*)\]\(([^)]+)\)/g,
    '<img src="$2" alt="$1" loading="lazy">'
  );
  
  // Convert markdown links to HTML
  processed = processed.replace(
    /\[([^\]]+)\]\(([^)]+)\)/g,
    '<a href="$2" target="_blank">$1</a>'
  );
  
  // Convert bold
  processed = processed.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  
  // Convert italic
  processed = processed.replace(/\*([^*]+)\*/g, '<em>$1</em>');
  
  // Convert newlines to <br>
  processed = processed.replace(/\n/g, '<br>');
  
  return processed;
}

// Escape HTML to prevent XSS
function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

// Format date
function formatDate(date) {
  return date.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric'
  });
}

// Format time
function formatTime(date) {
  return date.toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit'
  });
}

// Show/hide loading state
function showLoading(show) {
  const loading = document.getElementById('loading');
  if (show) {
    loading.classList.remove('hidden');
  } else {
    loading.classList.add('hidden');
  }
}

// Show error message
function showError(message) {
  const error = document.getElementById('error');
  error.textContent = message;
  error.classList.remove('hidden');
}

// Hide error message
function hideError() {
  document.getElementById('error').classList.add('hidden');
}

// Hide results
function hideResults() {
  document.getElementById('results').classList.add('hidden');
}

// Allow Enter key to trigger search
document.addEventListener('DOMContentLoaded', () => {
  const inputs = document.querySelectorAll('input');
  inputs.forEach(input => {
    input.addEventListener('keypress', (e) => {
      if (e.key === 'Enter') {
        searchConversation();
      }
    });
  });
});
