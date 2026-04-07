import os
import sys
from database import SessionLocal
import models
import storage
from opensearchpy import OpenSearch
import os

OPENSEARCH_HOST = os.getenv("OPENSEARCH_HOST", "opensearch")
opensearch_client = OpenSearch(
    hosts=[{'host': OPENSEARCH_HOST, 'port': 9200}],
    http_compress=True,
    use_ssl=False,
    verify_certs=False,
    ssl_assert_hostname=False,
    ssl_show_warn=False,
)

def run_purge():
    # 1. Connect to DB
    db = SessionLocal()
    
    # 2. Get all distinct files currently in MinIO Bucket
    minio_client = storage.minio_client
    bucket = storage.BUCKET_NAME
    
    if not minio_client.bucket_exists(bucket):
        valid_storage_paths = set()
    else:
        objects = minio_client.list_objects(bucket, recursive=True)
        valid_storage_paths = {obj.object_name for obj in objects}
        
    print(f"[{len(valid_storage_paths)}] valid objects found in MinIO.")

    # 3. Scan PostgreSQL
    all_docs = db.query(models.Document).all()
    print(f"[{len(all_docs)}] documents found in PostgreSQL.")
    
    deleted_count = 0
    
    for doc in all_docs:
        if doc.storage_path not in valid_storage_paths:
            print(f"Removing zombie: {doc.filename} (ID: {doc.id})")
            
            # Remove from OpenSearch if exists
            try:
                opensearch_client.delete(index="documents", id=str(doc.id), ignore=[400, 404])
            except Exception as e:
                pass
            
            # Remove from audit logs explicitly since relationship cascade isn't configured
            db.query(models.AuditLog).filter(models.AuditLog.document_id == doc.id).delete()
            
            # Remove from docs
            db.delete(doc)
            deleted_count += 1
            
    db.commit()
    print(f"Purge complete. Removed {deleted_count} zombies from PostgreSQL and OpenSearch.")

if __name__ == "__main__":
    run_purge()
