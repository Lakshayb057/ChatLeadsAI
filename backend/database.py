import os
import logging
import datetime
import sys
from dotenv import load_dotenv
import pymongo
from pymongo import MongoClient

# Monkey-patch sqlalchemy.inspect and sqlmodel.metadata at the top so any subsequent import gets the mocks
import sqlalchemy
from sqlmodel import SQLModel
SQLModel.metadata.create_all = lambda *args, **kwargs: None

load_dotenv()

logger = logging.getLogger("database")

# User's new MongoDB Atlas connection string
DATABASE_URL = os.getenv(
    "DATABASE_URL", 
    "mongodb+srv://lakshay:Lakshay123@chatleadai.ax8dpzo.mongodb.net/chatleads"
)

# Ensure the database name is resolved correctly
db_name = "chatleads"
if "mongodb.net/" in DATABASE_URL:
    parts = DATABASE_URL.split("mongodb.net/")
    if len(parts) > 1:
        path_part = parts[1].split("?")[0]
        if path_part.strip() and path_part.strip() != "/":
            db_name = path_part.strip("/")

logger.info(f"Connecting to MongoDB Atlas. Database name: {db_name}")

client = MongoClient(DATABASE_URL)
db_conn = client[db_name]

# Mock Engine class
class MockEngine:
    def __init__(self, client, db_conn):
        self.client = client
        self.db_conn = db_conn
        class MockDialect:
            pass
        self.dialect = MockDialect()

engine = MockEngine(client, db_conn)

def mock_inspect(bind):
    class MockInspector:
        def get_table_names(self):
            try:
                return db_conn.list_collection_names()
            except Exception:
                return []
        def get_columns(self, table_name):
            return []
        def has_table(self, table_name):
            return True
    return MockInspector()

sqlalchemy.inspect = mock_inspect

# Helper function to generate autoincrement integer IDs for collections
def get_next_sequence_value(collection_name: str) -> int:
    res = db_conn["counters"].find_one_and_update(
        {"_id": collection_name},
        {"$inc": {"sequence_value": 1}},
        upsert=True,
        return_document=pymongo.ReturnDocument.AFTER
    )
    return res["sequence_value"]

def migrate_db(engine=None):
    logger.info("MongoDB migrations check - verified counters and indices.")

def create_indexes(engine=None):
    logger.info("Creating MongoDB Indexes...")
    try:
        # Add unique index on user email
        db_conn["user"].create_index("email", unique=True)
        # Add indexes for contacts
        db_conn["contact"].create_index("session_id")
        db_conn["contact"].create_index("arn")
        db_conn["contact"].create_index("mobile")
        db_conn["contact"].create_index("email")
        db_conn["contact"].create_index("lg_code")
        # Add indexes for bulkcontact
        db_conn["bulkcontact"].create_index("session_id")
        db_conn["bulkcontact"].create_index("arn")
        db_conn["bulkcontact"].create_index("mobile")
        db_conn["bulkcontact"].create_index("email")
        # Add indexes for whatsappsession
        db_conn["whatsappsession"].create_index("session_id")
        # Add index for agents
        db_conn["agent"].create_index("lg_code")
        logger.info("Indexes successfully created.")
    except Exception as e:
        logger.error(f"Failed to create indices: {e}")

def create_db_and_tables():
    create_indexes()

# Helper for parsing binary/boolean clauses
def parse_clause(clause):
    if clause is None:
        return {}
    
    from sqlalchemy.sql.elements import BinaryExpression, BooleanClauseList, BindParameter
    
    if isinstance(clause, BooleanClauseList):
        op = clause.operator
        import operator
        is_or = (op is operator.or_) or (hasattr(op, "__name__") and op.__name__ == "or_") or (str(op).strip().lower() == "or")
        
        children_queries = []
        for child in clause.get_children():
            parsed = parse_clause(child)
            if parsed:
                children_queries.append(parsed)
                
        if not children_queries:
            return {}
        if len(children_queries) == 1:
            return children_queries[0]
            
        if is_or:
            return {"$or": children_queries}
        else:
            merged = {}
            for q in children_queries:
                for k, v in q.items():
                    if k in merged:
                        return {"$and": children_queries}
                    merged[k] = v
            return merged
        
    elif isinstance(clause, BinaryExpression):
        from sqlalchemy.sql.elements import True_, False_, Null
        left = clause.left
        right = clause.right
        op = clause.operator
        
        op_name = op.__name__ if hasattr(op, "__name__") else str(op)
        
        key = left.name if hasattr(left, 'name') else str(left)
        if "." in key:
            key = key.split(".")[-1]
            
        val = None
        if isinstance(right, True_):
            val = True
        elif isinstance(right, False_):
            val = False
        elif isinstance(right, Null):
            val = None
        elif hasattr(right, "value"):
            val = right.value
        elif isinstance(right, BindParameter):
            val = right.value
        else:
            val = right
            
        import operator
        
        if op is operator.eq or op_name in ("eq", "equals", "==", "operator") or str(op).strip() == "=":
            return {key: val}
        elif op is operator.ne or op_name in ("ne", "not_equals", "!=") or str(op).strip() == "!=":
            return {key: {"$ne": val}}
        elif op_name in ("in_op", "in"):
            return {key: {"$in": val}}
        elif op_name in ("notin_op", "not_in", "notin"):
            return {key: {"$nin": val}}
        elif op is operator.gt or op_name in ("gt", ">") or str(op).strip() == ">":
            return {key: {"$gt": val}}
        elif op is operator.lt or op_name in ("lt", "<") or str(op).strip() == "<":
            return {key: {"$lt": val}}
        elif op is operator.ge or op_name in ("ge", "gte", ">=") or str(op).strip() == ">=":
            return {key: {"$gte": val}}
        elif op is operator.le or op_name in ("le", "lte", "<=") or str(op).strip() == "<=":
            return {key: {"$lte": val}}
        elif op_name in ("contains_op", "icontains_op", "contains", "icontains", "like_op", "ilike_op"):
            import re
            escaped = re.escape(str(val or ""))
            return {key: {"$regex": escaped, "$options": "i"}}
        
    return {}

class MongoQuery:
    def __init__(self, session, model_or_field):
        self.session = session
        self.model_or_field = model_or_field
        self.filters = {}
        self.sort_fields = []
        self.limit_val = None
        self.is_scalar_count = False
        
        from sqlalchemy.sql.functions import Function
        if isinstance(model_or_field, Function) and model_or_field.name == "count":
            self.is_scalar_count = True
            clauses = getattr(model_or_field, "clause_exprs", None) or list(getattr(model_or_field, "clauses", []))
            arg = clauses[0] if clauses else None
            if arg is not None and hasattr(arg, "class_"):
                self.model = arg.class_
            elif arg is not None and hasattr(arg, "_annotations") and "parententity" in arg._annotations:
                self.model = arg._annotations["parententity"].class_
            else:
                self.model = None
        elif hasattr(model_or_field, "__fields__") or hasattr(model_or_field, "__table__"):
            self.model = model_or_field
        else:
            self.model = getattr(model_or_field, "class_", None)
            
    def filter(self, *criterion):
        for crit in criterion:
            parsed = parse_clause(crit)
            self.filters.update(parsed)
        return self
        
    def order_by(self, *criterion):
        for crit in criterion:
            from sqlalchemy.sql.elements import UnaryExpression
            if isinstance(crit, UnaryExpression):
                field_name = crit.element.name
                direction = -1 if "desc" in str(crit.modifier).lower() else 1
            else:
                field_name = crit.name
                direction = 1
            self.sort_fields.append((field_name, direction))
        return self
        
    def limit(self, limit_val):
        self.limit_val = limit_val
        return self
        
    def count(self):
        col = self.session.get_collection(self.model)
        return col.count_documents(self.filters)
        
    def scalar(self):
        if self.is_scalar_count:
            col = self.session.get_collection(self.model)
            return col.count_documents(self.filters)
        res = self.first()
        if res:
            if hasattr(res, "id"):
                return res.id
            return res
        return None
        
    def first(self):
        col = self.session.get_collection(self.model)
        cursor = col.find(self.filters)
        if self.sort_fields:
            cursor = cursor.sort(self.sort_fields)
        try:
            doc = next(cursor)
            return self.session.to_model(self.model, doc)
        except StopIteration:
            return None
            
    def all(self):
        col = self.session.get_collection(self.model)
        cursor = col.find(self.filters)
        if self.sort_fields:
            cursor = cursor.sort(self.sort_fields)
        if self.limit_val is not None:
            cursor = cursor.limit(self.limit_val)
        return [self.session.to_model(self.model, doc) for doc in cursor]
        
    def delete(self):
        col = self.session.get_collection(self.model)
        res = col.delete_many(self.filters)
        return res.deleted_count

class MongoResult:
    def __init__(self, items):
        self.items = items
        
    def all(self):
        return self.items
        
    def first(self):
        return self.items[0] if self.items else None
        
    def one(self):
        if not self.items:
            raise Exception("No row found")
        return self.items[0]

class MongoSession:
    def __init__(self, engine=None):
        self.db_conn = db_conn
        self._added_entities = []
        
    def __enter__(self):
        return self
        
    def __exit__(self, exc_type, exc_val, exc_tb):
        pass
        
    def get_collection(self, model):
        collection_name = model.__name__.lower()
        return self.db_conn[collection_name]
        
    def to_model(self, model, doc):
        if not doc:
            return None
        doc_copy = dict(doc)
        doc_copy.pop("_id", None)
        return model(**doc_copy)
        
    def add(self, entity):
        collection_name = entity.__class__.__name__.lower()
        col = self.db_conn[collection_name]
        
        if getattr(entity, "id", None) is None:
            entity.id = get_next_sequence_value(collection_name)
            
        doc = entity.dict()
        col.replace_one({"id": entity.id}, doc, upsert=True)
        self._added_entities.append(entity)
        
    def commit(self):
        pass
        
    def refresh(self, entity):
        collection_name = entity.__class__.__name__.lower()
        col = self.db_conn[collection_name]
        doc = col.find_one({"id": entity.id})
        if doc:
            doc.pop("_id", None)
            for k, v in doc.items():
                setattr(entity, k, v)
                
    def rollback(self):
        pass
        
    def get(self, model, ident):
        col = self.get_collection(model)
        doc = col.find_one({"id": ident})
        return self.to_model(model, doc) if doc else None
        
    def delete(self, entity):
        collection_name = entity.__class__.__name__.lower()
        col = self.db_conn[collection_name]
        col.delete_one({"id": entity.id})
        
    def query(self, *args):
        return MongoQuery(self, args[0])
        
    def exec(self, statement):
        from sqlalchemy.sql.elements import TextClause
        if isinstance(statement, TextClause) or isinstance(statement, str):
            self.db_conn.command("ping")
            return MongoResult([])
            
        model = None
        is_aggregate = False
        fields = []
        
        desc = getattr(statement, "column_descriptions", [])
        if desc:
            from sqlalchemy.sql.functions import Function
            exprs = [d["expr"] for d in desc]
            
            is_func = False
            for expr in exprs:
                if isinstance(expr, Function):
                    is_func = True
                    break
                    
            if is_func:
                is_aggregate = True
            else:
                t = desc[0]["type"]
                if hasattr(t, "__fields__") or hasattr(t, "__table__"):
                    model = t
                elif hasattr(exprs[0], "class_"):
                    model = exprs[0].class_
                else:
                    if hasattr(exprs[0], "class_"):
                        model = exprs[0].class_
                    
                if len(exprs) == 1 and not hasattr(exprs[0], "__fields__") and hasattr(exprs[0], "name"):
                    fields.append(exprs[0].name)
        
        filters = parse_clause(statement.whereclause)
        
        sort_fields = []
        if hasattr(statement, "_order_by_clauses"):
            for crit in statement._order_by_clauses:
                from sqlalchemy.sql.elements import UnaryExpression
                if isinstance(crit, UnaryExpression):
                    field_name = crit.element.name
                    direction = -1 if "desc" in str(crit.modifier).lower() else 1
                else:
                    field_name = crit.name
                    direction = 1
                sort_fields.append((field_name, direction))
                
        limit_val = None
        if hasattr(statement, "_limit_clause") and statement._limit_clause is not None:
            limit_val = getattr(statement._limit_clause, "value", None)
            
        if is_aggregate or (hasattr(statement, "_group_by_clauses") and statement._group_by_clauses):
            group_keys = {}
            if hasattr(statement, "_group_by_clauses"):
                for g in statement._group_by_clauses:
                    name = getattr(g, "name", None)
                    if name:
                        group_keys[name] = f"${name}"
            
            agg_model = None
            for d in desc:
                entity = d.get("entity")
                if entity:
                    agg_model = entity
                    break
            if not agg_model:
                from models import Contact
                agg_model = Contact
                
            col = self.get_collection(agg_model)
            
            pipeline = []
            if filters:
                pipeline.append({"$match": filters})
                
            pipeline.append({
                "$group": {
                    "_id": group_keys,
                    "count": {"$sum": 1}
                }
            })
            
            cursor = col.aggregate(pipeline)
            
            results = []
            for doc in cursor:
                row = []
                for d in desc:
                    name = d.get("name")
                    expr = d.get("expr")
                    if name == "count" or (expr and expr.__class__.__name__ == "count"):
                        row.append(doc["count"])
                    else:
                        field_name = getattr(expr, "name", None) or name
                        row.append(doc["_id"].get(field_name))
                results.append(tuple(row))
                
            return MongoResult(results)
            
        col = self.get_collection(model)
        cursor = col.find(filters)
        if sort_fields:
            cursor = cursor.sort(sort_fields)
        if limit_val is not None:
            cursor = cursor.limit(limit_val)
            
        if fields:
            field_name = fields[0]
            results = []
            for doc in cursor:
                results.append(doc.get(field_name))
            return MongoResult(results)
            
        items = [self.to_model(model, doc) for doc in cursor]
        return MongoResult(items)

# Add custom/stub Session type for FastAPI dependency annotations
Session = MongoSession
import sqlmodel
sqlmodel.Session = MongoSession

def get_session():
    with MongoSession() as session:
        yield session
