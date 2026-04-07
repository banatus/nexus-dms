from opensearchpy import OpenSearch
import os

OPENSEARCH_HOST = os.getenv("OPENSEARCH_HOST", "opensearch")
OPENSEARCH_PORT = int(os.getenv("OPENSEARCH_PORT", 9200))
INDEX_NAME = "documents"

# Initialize OpenSearch client
client = OpenSearch(
    hosts=[{'host': OPENSEARCH_HOST, 'port': OPENSEARCH_PORT}],
    http_compress=True,
    # if using basic auth with opensearch:
    # http_auth=('admin', 'O@penSearchAdmin123!'),
    use_ssl=False,
    verify_certs=False,
    ssl_assert_hostname=False,
    ssl_show_warn=False,
)

def create_index_if_not_exists():
    if not client.indices.exists(index=INDEX_NAME):
        index_body = {
            'settings': {
                'index': {'number_of_shards': 1},
                'analysis': {
                    'analyzer': {
                        'thai_analyzer': {
                            'type': 'custom',
                            'tokenizer': 'thai',
                            'filter': ['lowercase', 'stop']
                        }
                    }
                }
            },
            'mappings': {
                'properties': {
                    'document_id': {'type': 'integer'},
                    'content': {'type': 'text', 'analyzer': 'thai_analyzer'},
                    'filename': {'type': 'keyword'},
                    'customer_id': {'type': 'keyword'},
                    'document_class': {'type': 'keyword'},
                    'summary': {'type': 'text', 'analyzer': 'thai_analyzer'}
                }
            }
        }
        client.indices.create(index=INDEX_NAME, body=index_body)

def index_document(document_id, filename, customer_id, text_content, document_class=None, summary=None):
    create_index_if_not_exists()
    doc = {
        'document_id': document_id,
        'filename': filename,
        'customer_id': customer_id if customer_id else "unknown",
        'document_class': document_class if document_class else "Unclassified",
        'summary': summary if summary else "",
        'content': text_content
    }
    client.index(index=INDEX_NAME, body=doc, id=document_id)

def search_documents(query: str):
    create_index_if_not_exists()
    
    if not query.strip():
        # Return all documents (match_all) if query is empty
        search_body = {
            'query': {'match_all': {}},
            'size': 50,
            'sort': [{ 'document_id': 'desc' }]
        }
    else:
        # Search ONLY structured fields (not raw content) to avoid false positives from noisy OCR text.
        # Priority: filename > customer_id > document_class > summary
        search_body = {
            'min_score': 0.1, # Lowered from 0.5 to be more permissive
            'query': {
            'bool': {
                'should': [
                    # Exact phrase match on high-value fields
                    {
                        'multi_match': {
                            'query': query,
                            'fields': ['filename^10', 'customer_id^8', 'document_class^6', 'summary^3'],
                            'type': 'phrase',
                            'boost': 5,
                        }
                    },
                    # All words AND match on high-value fields
                    {
                        'multi_match': {
                            'query': query,
                            'fields': ['filename^8', 'customer_id^6', 'document_class^5', 'summary^2'],
                            'operator': 'and',
                            'boost': 2,
                        }
                    },
                    # Any-word match on summary or full content (fallback)
                    {
                        'multi_match': {
                            'query': query,
                            'fields': ['summary^2', 'content^1'],
                            'boost': 1,
                        }
                    },
                ],
                'minimum_should_match': 1,
            }
        },
        'size': 30,
    }
    response = client.search(index=INDEX_NAME, body=search_body)
    return [hit['_source'] for hit in response['hits']['hits']]

def delete_document(document_id):
    try:
        client.delete(index=INDEX_NAME, id=str(document_id), ignore=[400, 404])
    except Exception as e:
        print(f"Error deleting from OpenSearch: {e}")

# Alias for tests
delete_document_from_index = delete_document
