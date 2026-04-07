from minio import Minio
import os
import uuid

MINIO_ENDPOINT = os.getenv("MINIO_ENDPOINT", "minio:9000")
MINIO_ROOT_USER = os.getenv("MINIO_ROOT_USER", "minioadmin")
MINIO_ROOT_PASSWORD = os.getenv("MINIO_ROOT_PASSWORD", "minioadmin")
BUCKET_NAME = "documents"

minio_client = Minio(
    MINIO_ENDPOINT,
    access_key=MINIO_ROOT_USER,
    secret_key=MINIO_ROOT_PASSWORD,
    secure=False
)

def upload_file_to_minio(file_stream, filename, content_type):
    # check if bucket exists, if not create it
    if not minio_client.bucket_exists(BUCKET_NAME):
        minio_client.make_bucket(BUCKET_NAME)
    
    unique_filename = f"{uuid.uuid4()}_{filename}"
    
    # get file size
    file_stream.seek(0, 2)
    file_size = file_stream.tell()
    file_stream.seek(0)
    
    minio_client.put_object(
        BUCKET_NAME,
        unique_filename,
        file_stream,
        length=file_size,
        content_type=content_type
    )
    return unique_filename

# Helper to get file stream
def get_file_stream_from_minio(object_name):
    response = minio_client.get_object(BUCKET_NAME, object_name)
    return response
def get_total_storage_size():
    if not minio_client.bucket_exists(BUCKET_NAME):
        return 0
    total_size = 0
    objects = minio_client.list_objects(BUCKET_NAME, recursive=True)
    for obj in objects:
        total_size += obj.size
    return total_size

def delete_file_from_minio(object_name):
    try:
        minio_client.remove_object(BUCKET_NAME, object_name)
    except Exception as e:
        print(f"Error deleting from MinIO: {e}")

# For testing/mocking compatibility
upload_file = upload_file_to_minio
list_objects = lambda: minio_client.list_objects(BUCKET_NAME, recursive=True)
delete_file = delete_file_from_minio
